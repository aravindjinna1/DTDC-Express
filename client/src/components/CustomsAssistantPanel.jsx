import { useMemo, useState } from 'react';
import { FileCheck2, Globe2, Search } from 'lucide-react';
import {
  lookupHsCodes,
  PROHIBITED_ITEMS_CHECKLIST,
} from '@shared/logisticsIntelligence.js';

export default function CustomsAssistantPanel({ customsData, onChange }) {
  const [hsQuery, setHsQuery] = useState('');
  const hsResults = useMemo(() => lookupHsCodes(hsQuery).slice(0, 6), [hsQuery]);

  function setField(key, val) {
    onChange({ ...customsData, [key]: val });
  }

  return (
    <section className="bg-white dark:bg-[#3B3E48] rounded-3xl p-6 sm:p-7 shadow-card space-y-5">
      <div className="flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] dark:bg-[#2D485F] text-[#1D4ED8] dark:text-[#7DD3FC] flex items-center justify-center">
          <Globe2 className="w-4 h-4" aria-hidden="true" />
        </div>
        <div>
          <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7]">
            Customs &amp; Commercial Invoice Assistant
          </h2>
          <p className="text-xs text-[#5C5162] dark:text-[#D8D6E0]">
            Prepare HS codes and compliance details to prevent international border delays.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
            HS Tariff Code
          </label>
          <input
            type="text"
            value={customsData.hsCode || ''}
            onChange={(e) => setField('hsCode', e.target.value)}
            placeholder="e.g. 8471.30"
            className="w-full bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3.5 py-2.5 text-sm font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
            Export Reason
          </label>
          <select
            value={customsData.exportReason || 'Commercial Sample'}
            onChange={(e) => setField('exportReason', e.target.value)}
            className="w-full bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
          >
            <option value="Commercial Sample">Commercial Sample</option>
            <option value="Sale of Goods">Sale of Goods</option>
            <option value="Personal Gift">Personal Gift</option>
            <option value="Documents">Documents</option>
            <option value="Return / Repair">Return / Repair</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
            Detailed Contents Description (for Commercial Invoice)
          </label>
          <input
            type="text"
            value={customsData.contentsDescription || ''}
            onChange={(e) => setField('contentsDescription', e.target.value)}
            placeholder="e.g. 2x Cotton shirt samples, no batteries, non-hazardous"
            className="w-full bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
          />
        </div>
      </div>

      {/* Quick HS Code Lookup */}
      <div className="bg-[#FAF8FA] dark:bg-[#363943] rounded-2xl p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#8C8092] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="text"
            value={hsQuery}
            onChange={(e) => setHsQuery(e.target.value)}
            placeholder="Search HS code by item (laptop, tea, shirt, books)..."
            className="w-full bg-white dark:bg-[#474B57] rounded-xl pl-9 pr-3 py-2 text-xs text-[#1C1520] dark:text-[#F5F2F7] outline-none"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {hsResults.map((entry) => (
            <button
              key={entry.code}
              type="button"
              onClick={() => {
                onChange({
                  ...customsData,
                  hsCode: entry.code,
                  contentsDescription: customsData.contentsDescription || entry.label,
                });
              }}
              className="text-left rounded-xl p-2.5 bg-white dark:bg-[#474B57] hover:bg-[#FDF2F7] dark:hover:bg-[#5F3A51] transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-mono-tabular font-bold text-[#C02669] dark:text-[#F472B6]">
                  {entry.code}
                </span>
                <span className="text-[10px] text-[#5C5162] dark:text-[#D8D6E0]">
                  {entry.dutyHint}
                </span>
              </div>
              <p className="text-[11px] text-[#1C1520] dark:text-[#F5F2F7] mt-0.5 line-clamp-1">
                {entry.label}
              </p>
            </button>
          ))}
        </div>
      </div>

      {/* Prohibited Items Checklist */}
      <div className="space-y-2">
        <p className="text-xs font-semibold text-[#1C1520] dark:text-[#F5F2F7] flex items-center gap-1.5">
          <FileCheck2 className="w-4 h-4 text-[#15803D] dark:text-[#4ADE80]" aria-hidden="true" />
          Customs Compliance &amp; Prohibited Items Checklist
        </p>
        <ul className="space-y-1.5 text-xs text-[#5C5162] dark:text-[#D8D6E0] pl-5 list-disc">
          {PROHIBITED_ITEMS_CHECKLIST.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <label className="mt-2 flex items-center gap-2 text-xs font-medium text-[#1C1520] dark:text-[#F5F2F7] cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(customsData.checklistConfirmed)}
            onChange={(e) => setField('checklistConfirmed', e.target.checked)}
            className="rounded accent-[#C02669]"
          />
          I confirm this shipment contains no prohibited items and values match the invoice.
        </label>
      </div>
    </section>
  );
}
