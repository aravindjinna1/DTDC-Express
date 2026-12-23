import { useMemo, useState } from 'react';
import { Box, Leaf, Plus, Trash2 } from 'lucide-react';
import {
  buildRouteWaypoints,
  compareCarbonAcrossServices,
  recommendOptimalBox,
} from '@shared/logisticsIntelligence.js';

export default function BoxOptimizerPanel({
  origin,
  destination,
  weightKg,
  serviceType,
  isInternational,
  onApplyBox,
  onSelectService,
}) {
  const [items, setItems] = useState([
    { name: 'Primary Item', qty: 1, lengthCm: 24, widthCm: 16, heightCm: 8, weightKg: 1.0 },
  ]);

  const recommendation = useMemo(() => recommendOptimalBox(items), [items]);
  const carbonList = useMemo(() => {
    const route = buildRouteWaypoints(origin || {}, destination || {}, serviceType);
    return compareCarbonAcrossServices({
      distanceKm: route.totalDistanceKm,
      weightKg: Number(weightKg) || recommendation.billableWeightKg,
      isInternational,
    });
  }, [origin, destination, serviceType, weightKg, recommendation.billableWeightKg, isInternational]);

  function updateItem(idx, key, val) {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, [key]: val } : it)));
  }

  function addItem() {
    setItems((prev) => [
      ...prev,
      { name: `Item ${prev.length + 1}`, qty: 1, lengthCm: 18, widthCm: 12, heightCm: 6, weightKg: 0.5 },
    ]);
  }

  function removeItem(idx) {
    setItems((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  }

  return (
    <section className="bg-white dark:bg-[#3B3E48] rounded-3xl p-6 sm:p-7 shadow-card space-y-6">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FDF2F7] dark:bg-[#543247] text-[#C02669] dark:text-[#F472B6] flex items-center justify-center">
              <Box className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7]">
                Smart Box Optimizer
              </h2>
              <p className="text-xs text-[#5C5162] dark:text-[#D8D6E0]">
                Compare actual vs. volumetric weight to pick the smallest box and save on shipping.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={addItem}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FAF8FA] dark:bg-[#474B57] text-xs font-semibold text-[#1C1520] dark:text-[#F5F2F7] hover:text-[#C02669] dark:hover:text-[#F472B6] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Add Item
          </button>
        </div>

        <div className="space-y-2.5">
          {items.map((item, idx) => (
            <div
              key={idx}
              className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-center bg-[#FAF8FA] dark:bg-[#363943] rounded-xl p-2.5"
            >
              <input
                type="text"
                aria-label={`Item ${idx + 1} name`}
                value={item.name}
                onChange={(e) => updateItem(idx, 'name', e.target.value)}
                className="col-span-2 sm:col-span-3 bg-white dark:bg-[#474B57] rounded-lg px-2.5 py-1.5 text-xs text-[#1C1520] dark:text-[#F5F2F7] outline-none"
              />
              <input
                type="number"
                min="1"
                aria-label="Quantity"
                value={item.qty}
                onChange={(e) => updateItem(idx, 'qty', Number(e.target.value))}
                placeholder="Qty"
                className="sm:col-span-1 bg-white dark:bg-[#474B57] rounded-lg px-2 py-1.5 text-xs font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
              />
              <input
                type="number"
                min="1"
                aria-label="Length cm"
                value={item.lengthCm}
                onChange={(e) => updateItem(idx, 'lengthCm', Number(e.target.value))}
                placeholder="L"
                className="sm:col-span-2 bg-white dark:bg-[#474B57] rounded-lg px-2 py-1.5 text-xs font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
              />
              <input
                type="number"
                min="1"
                aria-label="Width cm"
                value={item.widthCm}
                onChange={(e) => updateItem(idx, 'widthCm', Number(e.target.value))}
                placeholder="W"
                className="sm:col-span-2 bg-white dark:bg-[#474B57] rounded-lg px-2 py-1.5 text-xs font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
              />
              <input
                type="number"
                min="1"
                aria-label="Height cm"
                value={item.heightCm}
                onChange={(e) => updateItem(idx, 'heightCm', Number(e.target.value))}
                placeholder="H"
                className="sm:col-span-1 bg-white dark:bg-[#474B57] rounded-lg px-2 py-1.5 text-xs font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
              />
              <input
                type="number"
                min="0.1"
                step="0.1"
                aria-label="Weight kg"
                value={item.weightKg}
                onChange={(e) => updateItem(idx, 'weightKg', Number(e.target.value))}
                placeholder="kg"
                className="sm:col-span-2 bg-white dark:bg-[#474B57] rounded-lg px-2 py-1.5 text-xs font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
              />
              <button
                type="button"
                onClick={() => removeItem(idx)}
                aria-label="Remove item"
                className="sm:col-span-1 flex items-center justify-center p-1.5 text-[#8C8092] hover:text-[#B91C1C] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>

        <div className="mt-4 rounded-2xl bg-[#FDF2F7] dark:bg-[#543247] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-xs space-y-1">
            <p className="font-bold text-sm text-[#1C1520] dark:text-[#F5F2F7]">
              Recommended: {recommendation.recommendedBox.name}
            </p>
            <p className="text-[#5C5162] dark:text-[#D8D6E0] font-mono-tabular">
              {recommendation.recommendedBox.lengthCm} × {recommendation.recommendedBox.widthCm} ×{' '}
              {recommendation.recommendedBox.heightCm} cm · Actual {recommendation.actualWeightKg} kg · Vol{' '}
              {recommendation.volumetricWeightKg} kg
            </p>
            <p className="text-[#831843] dark:text-[#F9A8D4]">{recommendation.advice}</p>
          </div>
          <button
            type="button"
            onClick={() => onApplyBox && onApplyBox(recommendation)}
            className="px-4 py-2.5 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-xs font-semibold shadow-magenta-btn whitespace-nowrap cursor-pointer"
          >
            Apply Box &amp; Weight
          </button>
        </div>
      </div>

      {/* Carbon Footprint & Eco-Route Comparison */}
      <div className="pt-5 border-t border-black/5 dark:border-white/10">
        <div className="flex items-center gap-2 mb-3">
          <Leaf className="w-4 h-4 text-[#15803D] dark:text-[#4ADE80]" aria-hidden="true" />
          <h3 className="font-display text-sm font-bold text-[#1C1520] dark:text-[#F5F2F7]">
            Carbon Footprint &amp; Eco-Route Comparison
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {carbonList.map((est) => {
            const active = est.serviceType === serviceType;
            return (
              <button
                key={est.serviceType}
                type="button"
                onClick={() => onSelectService && onSelectService(est.serviceType)}
                className={`text-left rounded-2xl p-3.5 transition-all cursor-pointer ${
                  active
                    ? 'bg-[#F0FDF4] dark:bg-[#2B4C3C] ring-2 ring-[#15803D]/50'
                    : 'bg-[#FAF8FA] dark:bg-[#363943] hover:bg-white dark:hover:bg-[#4C505F]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#1C1520] dark:text-[#F5F2F7]">
                    {est.serviceType}
                  </span>
                  <span className="text-[11px] font-mono-tabular font-bold text-[#15803D] dark:text-[#4ADE80]">
                    {est.rating}
                  </span>
                </div>
                <p className="mt-1.5 font-mono-tabular text-base font-bold text-[#1C1520] dark:text-[#F5F2F7]">
                  {est.kgCo2} kg CO₂
                </p>
                <p className="text-[11px] text-[#5C5162] dark:text-[#D8D6E0] mt-0.5">
                  {est.savingsPctVsHighest > 0
                    ? `${est.savingsPctVsHighest}% lower emissions · ₹${est.offsetCostInr} offset`
                    : `Fastest uplift · ₹${est.offsetCostInr} offset`}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
