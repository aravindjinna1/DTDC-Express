import { useEffect, useId, useRef, useState } from 'react';
import { Loader2, MapPin } from 'lucide-react';
import { api } from '../api/client.js';

export default function PlaceAutocompleteInput({
  id,
  value,
  onChange,
  onSelect,
  country = '',
  type = 'city',
  placeholder = '',
  required = false,
  className = '',
  ariaLabel,
}) {
  const generatedId = useId();
  const listboxId = `${id || generatedId}-suggestions`;
  const wrapperRef = useRef(null);
  const debounceRef = useRef(null);
  const abortRef = useRef(null);
  const skipNextFetchRef = useRef(false);

  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  function scheduleLookup(nextText) {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (abortRef.current) abortRef.current.abort();

    const trimmed = String(nextText || '').trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setOpen(false);
      setLoading(false);
      setSearched(false);
      setActiveIndex(-1);
      return;
    }

    debounceRef.current = setTimeout(async () => {
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      setOpen(true);
      try {
        const res = await api.get('/geo/autocomplete', {
          params: {
            text: trimmed,
            country: country || undefined,
            type,
            limit: 6,
          },
          signal: controller.signal,
        });
        const items = Array.isArray(res.data?.suggestions) ? res.data.suggestions : [];
        setSuggestions(items);
        setActiveIndex(items.length > 0 ? 0 : -1);
        setSearched(true);
      } catch (err) {
        if (err?.name !== 'CanceledError' && err?.name !== 'AbortError') {
          setSuggestions([]);
          setSearched(true);
        }
      } finally {
        if (abortRef.current === controller) {
          setLoading(false);
        }
      }
    }, 280);
  }

  function handleInputChange(e) {
    const nextVal = e.target.value;
    onChange(nextVal);
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return;
    }
    scheduleLookup(nextVal);
  }

  function chooseSuggestion(item) {
    skipNextFetchRef.current = true;
    setOpen(false);
    setActiveIndex(-1);
    setSuggestions([]);
    setSearched(false);
    if (onSelect) {
      onSelect(item);
    } else {
      onChange(type === 'address' ? item.line1 || item.label : item.city || item.label);
    }
  }

  function handleKeyDown(e) {
    if (!open) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (suggestions.length > 0) {
        setActiveIndex((prev) => (prev + 1) % suggestions.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (suggestions.length > 0) {
        setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
      }
    } else if (e.key === 'Enter' && activeIndex >= 0 && suggestions[activeIndex]) {
      e.preventDefault();
      chooseSuggestion(suggestions[activeIndex]);
    } else if (e.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
    }
  }

  return (
    <div ref={wrapperRef} className="relative">
      <div className="relative">
        <input
          id={id}
          type="text"
          role="combobox"
          aria-label={ariaLabel}
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-activedescendant={
            open && activeIndex >= 0 && suggestions[activeIndex]
              ? `${listboxId}-opt-${activeIndex}`
              : undefined
          }
          autoComplete="off"
          required={required}
          value={value}
          onChange={handleInputChange}
          onFocus={() => {
            if (suggestions.length > 0) setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={`${className} ${loading ? 'pr-9' : ''}`}
        />
        {loading && (
          <Loader2
            className="w-4 h-4 text-[#C02669] dark:text-[#F472B6] animate-spin absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
        )}
      </div>

      {open && (loading || suggestions.length > 0 || searched) && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute z-50 left-0 min-w-full sm:min-w-[240px] mt-1.5 bg-white dark:bg-[#343741] rounded-xl shadow-[0_12px_32px_-8px_rgba(28,21,32,0.22)] dark:shadow-[0_12px_32px_-8px_rgba(0,0,0,0.55)] border border-[#EFE9EE] dark:border-white/10 py-1.5 max-h-60 overflow-y-auto"
        >
          {loading && suggestions.length === 0 && (
            <li className="px-3.5 py-2.5 text-xs text-[#8C8092] dark:text-[#B8BAC6]">
              Searching locations...
            </li>
          )}

          {!loading && searched && suggestions.length === 0 && (
            <li className="px-3.5 py-2.5 text-xs text-[#8C8092] dark:text-[#B8BAC6]">
              No matching places found
            </li>
          )}

          {suggestions.map((item, idx) => {
            const isHighlighted = idx === activeIndex;
            return (
              <li
                key={item.id}
                id={`${listboxId}-opt-${idx}`}
                role="option"
                aria-selected={isHighlighted}
                onMouseEnter={() => setActiveIndex(idx)}
                onMouseDown={(e) => {
                  // Prevent input blur before selection runs
                  e.preventDefault();
                  chooseSuggestion(item);
                }}
                className={`px-3.5 py-2 cursor-pointer flex items-start gap-2.5 text-left transition-colors ${
                  isHighlighted
                    ? 'bg-[#FDF2F7] dark:bg-[#543247] text-[#1C1520] dark:text-[#F5F2F7]'
                    : 'text-[#1C1520] dark:text-[#F5F2F7] hover:bg-[#FAF8FA] dark:hover:bg-[#424652]'
                }`}
              >
                <MapPin
                  className="w-3.5 h-3.5 text-[#C02669] dark:text-[#F472B6] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold truncate">{item.label}</p>
                  <p className="text-[11px] text-[#5C5162] dark:text-[#D8D6E0] truncate">
                    {item.secondary}
                    {item.postalCode ? ` · ${item.postalCode}` : ''}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
