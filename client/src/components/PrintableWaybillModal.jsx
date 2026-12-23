import { useMemo, useState } from 'react';
import { Printer, X } from 'lucide-react';
import { checkPostalServiceability, isInternationalCountry } from '@shared/shippingRules.js';

function buildBarcodeBars(code = '') {
  const clean = String(code || 'DTDC00000000X');
  const bars = [];
  let cursor = 0;
  for (let i = 0; i < clean.length; i += 1) {
    const charCode = clean.charCodeAt(i);
    const widths = [
      (charCode % 3) + 1.5,
      ((charCode >> 2) % 2) + 1.2,
      ((charCode >> 4) % 3) + 1.4,
      ((charCode >> 1) % 2) + 1.5,
    ];
    widths.forEach((w, idx) => {
      if (idx % 2 === 0) {
        bars.push({ x: cursor, width: w });
      }
      cursor += w + 1.6;
    });
  }
  return { bars, totalWidth: Math.max(120, cursor) };
}

export default function PrintableWaybillModal({ shipment, onClose }) {
  const [tab, setTab] = useState('waybill');

  const barcode = useMemo(
    () => buildBarcodeBars(shipment?.trackingId),
    [shipment?.trackingId]
  );

  if (!shipment) return null;

  const isInternational =
    isInternationalCountry(shipment.pickupAddress?.country) ||
    isInternationalCountry(shipment.deliveryAddress?.country) ||
    Boolean(shipment.customsData?.hsCode);
  const customs = shipment.customsData || {};
  const insurancePremium = Number(shipment.insurancePremium || 0);

  const breakdown = shipment.chargeBreakdown || {
    actualWeightKg: shipment.weightKg,
    volumetricWeightKg: shipment.weightKg,
    billedWeightKg: shipment.weightKg,
    baseCharge: Math.round((shipment.estimatedCharge || 0) * 0.65),
    weightCharge: Math.round((shipment.estimatedCharge || 0) * 0.2),
    handlingCharge: 0,
    subtotal: Math.round((shipment.estimatedCharge || 0) / 1.18),
    gstAmount: Math.round((shipment.estimatedCharge || 0) - (shipment.estimatedCharge || 0) / 1.18),
    totalCharge: shipment.estimatedCharge || 0,
  };

  const pickupHub =
    checkPostalServiceability(shipment.pickupAddress?.postalCode).hubCode !== 'N/A'
      ? checkPostalServiceability(shipment.pickupAddress?.postalCode).hubCode
      : `${(shipment.pickupAddress?.city || 'ORG').slice(0, 3).toUpperCase()}-HUB`;
  const deliveryHub =
    checkPostalServiceability(shipment.deliveryAddress?.postalCode).hubCode !== 'N/A'
      ? checkPostalServiceability(shipment.deliveryAddress?.postalCode).hubCode
      : `${(shipment.deliveryAddress?.city || 'DLV').slice(0, 3).toUpperCase()}-HUB`;
  const bookedDate = shipment.createdAt
    ? new Date(shipment.createdAt).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : new Date().toLocaleDateString('en-IN');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Printable document for ${shipment.trackingId}`}
      className="print-sheet-wrapper fixed inset-0 z-50 bg-[#1C1520]/50 dark:bg-[#1E2028]/75 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="print-sheet bg-white rounded-3xl w-full max-w-2xl shadow-[0_24px_60px_-12px_rgba(28,21,32,0.28)] overflow-hidden my-auto">
        {/* Toolbar (hidden in print) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-[#FAF8FA] dark:bg-[#3B3E48] border-b border-black/5 dark:border-white/10">
          <div className="inline-flex bg-white dark:bg-[#474B57] rounded-xl p-1 shadow-soft-btn">
            <button
              type="button"
              onClick={() => setTab('waybill')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === 'waybill'
                  ? 'bg-[#C02669] text-white'
                  : 'text-[#5C5162] dark:text-[#D8D6E0] hover:text-[#1C1520] dark:hover:text-[#F5F2F7]'
              }`}
            >
              Airwaybill Label
            </button>
            <button
              type="button"
              onClick={() => setTab('invoice')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === 'invoice'
                  ? 'bg-[#C02669] text-white'
                  : 'text-[#5C5162] dark:text-[#D8D6E0] hover:text-[#1C1520] dark:hover:text-[#F5F2F7]'
              }`}
            >
              GST Tax Invoice
            </button>
            {isInternational && (
              <button
                type="button"
                onClick={() => setTab('customs')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  tab === 'customs'
                    ? 'bg-[#C02669] text-white'
                    : 'text-[#5C5162] dark:text-[#D8D6E0] hover:text-[#1C1520] dark:hover:text-[#F5F2F7]'
                }`}
              >
                Commercial Invoice
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-xs font-semibold shadow-magenta-btn cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                Print {tab === 'waybill' ? 'Label' : tab === 'customs' ? 'Commercial Invoice' : 'Invoice'}
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close print preview"
              className="p-2 rounded-xl bg-white dark:bg-[#474B57] text-[#5C5162] dark:text-[#D8D6E0] hover:text-[#1C1520] dark:hover:text-[#F5F2F7] shadow-soft-btn cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="p-7 sm:p-8 bg-white text-[#1C1520]">
          {tab === 'waybill' ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-black/10">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-[#C02669] text-white font-display font-bold text-xs">
                      DE
                    </span>
                    <span className="font-display font-bold text-lg text-[#1C1520]">
                      DTDC Express
                    </span>
                  </div>
                  <p className="text-xs text-[#5C5162] mt-1">
                    {shipment.serviceType} · {shipment.zone} Zone · {shipment.parcelType}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] uppercase tracking-wider text-[#8C8092]">Routing Pair</p>
                  <p className="font-mono-tabular text-base font-bold text-[#C02669]">
                    {pickupHub} &rarr; {deliveryHub}
                  </p>
                </div>
              </div>

              {/* Barcode Box */}
              <div className="bg-[#FAF8FA] rounded-2xl p-5 flex flex-col items-center text-center">
                <svg
                  viewBox={`0 0 ${barcode.totalWidth} 44`}
                  className="w-full max-w-xs h-12"
                  role="img"
                  aria-label={`Barcode for ${shipment.trackingId}`}
                >
                  {barcode.bars.map((bar, idx) => (
                    <rect
                      key={`${bar.x}-${idx}`}
                      x={bar.x}
                      y={2}
                      width={bar.width}
                      height={40}
                      fill="#1C1520"
                    />
                  ))}
                </svg>
                <p className="font-mono-tabular text-xl font-bold tracking-wider text-[#1C1520] mt-2">
                  {shipment.trackingId}
                </p>
              </div>

              {/* Sender & Recipient */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm">
                <div className="bg-[#FAF8FA] rounded-2xl p-4">
                  <p className="text-xs font-semibold text-[#C02669]">FROM (SENDER)</p>
                  <p className="font-semibold text-[#1C1520] mt-1.5">
                    {shipment.pickupAddress?.contactName}
                  </p>
                  <p className="text-xs text-[#5C5162]">{shipment.pickupAddress?.phone}</p>
                  <p className="text-xs text-[#5C5162] mt-1">
                    {shipment.pickupAddress?.line1}
                    {shipment.pickupAddress?.line2 ? `, ${shipment.pickupAddress.line2}` : ''}
                  </p>
                  <p className="text-xs font-semibold text-[#1C1520] mt-0.5 font-mono-tabular">
                    {shipment.pickupAddress?.city}, {shipment.pickupAddress?.state} —{' '}
                    {shipment.pickupAddress?.postalCode}
                  </p>
                </div>

                <div className="bg-[#FDF2F7]/65 rounded-2xl p-4">
                  <p className="text-xs font-semibold text-[#831843]">TO (RECIPIENT)</p>
                  <p className="font-semibold text-[#1C1520] mt-1.5">
                    {shipment.deliveryAddress?.contactName}
                  </p>
                  <p className="text-xs text-[#5C5162]">{shipment.deliveryAddress?.phone}</p>
                  <p className="text-xs text-[#5C5162] mt-1">
                    {shipment.deliveryAddress?.line1}
                    {shipment.deliveryAddress?.line2 ? `, ${shipment.deliveryAddress.line2}` : ''}
                  </p>
                  <p className="text-xs font-semibold text-[#1C1520] mt-0.5 font-mono-tabular">
                    {shipment.deliveryAddress?.city}, {shipment.deliveryAddress?.state} —{' '}
                    {shipment.deliveryAddress?.postalCode}
                  </p>
                </div>
              </div>

              {/* Specs Strip */}
              <div className="grid grid-cols-3 gap-4 pt-3 border-t border-black/10 text-xs">
                <div>
                  <p className="text-[#8C8092]">Booked Date</p>
                  <p className="font-mono-tabular font-semibold text-[#1C1520] mt-0.5">{bookedDate}</p>
                </div>
                <div>
                  <p className="text-[#8C8092]">Pickup Slot</p>
                  <p className="font-semibold text-[#1C1520] mt-0.5">
                    {shipment.pickupSchedule?.date
                      ? `${shipment.pickupSchedule.date} · ${shipment.pickupSchedule.slot || ''}`
                      : 'Standard Dispatch'}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[#8C8092]">Weight / Dimensions</p>
                  <p className="font-mono-tabular font-semibold text-[#1C1520] mt-0.5">
                    {shipment.weightKg} kg · {shipment.dimensions?.lengthCm}x
                    {shipment.dimensions?.widthCm}x{shipment.dimensions?.heightCm} cm
                  </p>
                </div>
              </div>

              {shipment.handlingInstructions && (
                <p className="text-xs bg-[#FAF8FA] rounded-xl px-4 py-2.5 text-[#5C5162]">
                  <span className="font-semibold text-[#1C1520]">Handling Note:</span>{' '}
                  {shipment.handlingInstructions}
                </p>
              )}
            </div>
          ) : tab === 'customs' ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-black/10">
                <div>
                  <p className="text-xs font-semibold text-[#1D4ED8]">COMMERCIAL / CUSTOMS INVOICE</p>
                  <h3 className="font-display text-xl font-bold text-[#1C1520] mt-0.5">
                    DTDC Express Global Export
                  </h3>
                  <p className="text-xs text-[#5C5162] mt-0.5">
                    Country of Origin: {customs.countryOfOrigin || shipment.pickupAddress?.country || 'India'}
                  </p>
                </div>
                <div className="text-right text-xs">
                  <p className="text-[#8C8092]">Invoice Number</p>
                  <p className="font-mono-tabular font-bold text-sm text-[#1C1520]">
                    {customs.invoiceNumber || `CI-${shipment.trackingId}`}
                  </p>
                  <p className="font-mono-tabular text-[#5C5162] mt-0.5">Date: {bookedDate}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-[#FAF8FA] rounded-2xl p-4">
                <div>
                  <p className="text-[#8C8092] font-semibold">Exporter (Shipper)</p>
                  <p className="font-semibold text-sm text-[#1C1520] mt-1">
                    {shipment.pickupAddress?.contactName}
                  </p>
                  <p className="text-[#5C5162]">
                    {shipment.pickupAddress?.line1}, {shipment.pickupAddress?.city},{' '}
                    {shipment.pickupAddress?.state} {shipment.pickupAddress?.postalCode}
                  </p>
                </div>
                <div>
                  <p className="text-[#8C8092] font-semibold">Consignee (Importer)</p>
                  <p className="font-semibold text-sm text-[#1C1520] mt-1">
                    {shipment.deliveryAddress?.contactName}
                  </p>
                  <p className="text-[#5C5162]">
                    {shipment.deliveryAddress?.line1}, {shipment.deliveryAddress?.city},{' '}
                    {shipment.deliveryAddress?.country} {shipment.deliveryAddress?.postalCode}
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className="text-xs text-[#8C8092] border-b border-black/10">
                      <th className="py-2.5 font-medium">Contents Description</th>
                      <th className="py-2.5 font-medium">HS Code</th>
                      <th className="py-2.5 font-medium">Reason</th>
                      <th className="py-2.5 font-medium text-right">Weight</th>
                      <th className="py-2.5 font-medium text-right">Declared Value</th>
                    </tr>
                  </thead>
                  <tbody className="text-sm">
                    <tr className="border-b border-black/5">
                      <td className="py-3 text-[#1C1520]">
                        {customs.contentsDescription || `${shipment.parcelType} consignment`}
                      </td>
                      <td className="py-3 font-mono-tabular font-semibold text-[#C02669]">
                        {customs.hsCode || '9999.00'}
                      </td>
                      <td className="py-3 text-xs text-[#5C5162]">
                        {customs.exportReason || 'Commercial Sample'}
                      </td>
                      <td className="py-3 text-right font-mono-tabular text-[#1C1520]">
                        {shipment.weightKg} kg
                      </td>
                      <td className="py-3 text-right font-mono-tabular font-bold text-[#1C1520]">
                        ₹{shipment.declaredValue || shipment.estimatedCharge}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="bg-[#EFF6FF] rounded-xl px-4 py-3 text-xs text-[#1E3A8A]">
                <p className="font-semibold">Exporter Declaration</p>
                <p className="mt-1">
                  I hereby certify that the information on this commercial invoice is true and correct,
                  and that the contents contain no prohibited or undeclared hazardous goods.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-black/10">
                <div>
                  <p className="text-xs font-semibold text-[#C02669]">TAX INVOICE (SAC 996812)</p>
                  <h3 className="font-display text-xl font-bold text-[#1C1520] mt-0.5">
                    DTDC Express Logistics
                  </h3>
                  <p className="text-xs text-[#5C5162] mt-0.5">
                    GSTIN: 29AABCD1429M1ZV · Pan-India Courier Network
                  </p>
                </div>
                <div className="text-right text-xs">
                  <p className="text-[#8C8092]">Invoice / AWB Ref</p>
                  <p className="font-mono-tabular font-bold text-sm text-[#1C1520]">
                    INV-{shipment.trackingId}
                  </p>
                  <p className="font-mono-tabular text-[#5C5162] mt-0.5">Issued: {bookedDate}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-[#FAF8FA] rounded-2xl p-4">
                <div>
                  <p className="text-[#8C8092]">Billed To (Consignor)</p>
                  <p className="font-semibold text-sm text-[#1C1520] mt-1">
                    {shipment.pickupAddress?.contactName}
                  </p>
                  <p className="text-[#5C5162]">
                    {shipment.pickupAddress?.line1}, {shipment.pickupAddress?.city},{' '}
                    {shipment.pickupAddress?.state} {shipment.pickupAddress?.postalCode}
                  </p>
                </div>
                <div>
                  <p className="text-[#8C8092]">Consignment Route</p>
                  <p className="font-semibold text-sm text-[#1C1520] mt-1">
                    {shipment.pickupAddress?.city} &rarr; {shipment.deliveryAddress?.city}
                  </p>
                  <p className="text-[#5C5162]">
                    Service: {shipment.serviceType} ({shipment.zone}) · Payment: {shipment.paymentStatus || 'Paid'}
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className="text-xs text-[#8C8092] border-b border-black/10">
                      <th className="py-2.5 font-medium">Description</th>
                      <th className="py-2.5 font-medium text-right">Details</th>
                      <th className="py-2.5 font-medium text-right">Amount (INR)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/5 text-sm">
                    <tr>
                      <td className="py-3 text-[#1C1520]">Base Freight ({shipment.serviceType})</td>
                      <td className="py-3 text-right font-mono-tabular text-xs text-[#5C5162]">
                        {shipment.zone} Zone
                      </td>
                      <td className="py-3 text-right font-mono-tabular text-[#1C1520]">
                        ₹{breakdown.baseCharge}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 text-[#1C1520]">Chargeable Weight Surcharge</td>
                      <td className="py-3 text-right font-mono-tabular text-xs text-[#5C5162]">
                        {breakdown.billedWeightKg || shipment.weightKg} kg billed
                      </td>
                      <td className="py-3 text-right font-mono-tabular text-[#1C1520]">
                        ₹{breakdown.weightCharge}
                      </td>
                    </tr>
                    {Number(breakdown.handlingCharge) > 0 && (
                      <tr>
                        <td className="py-3 text-[#1C1520]">Special Handling Cover</td>
                        <td className="py-3 text-right font-mono-tabular text-xs text-[#5C5162]">
                          {shipment.parcelType}
                        </td>
                        <td className="py-3 text-right font-mono-tabular text-[#1C1520]">
                          ₹{breakdown.handlingCharge}
                        </td>
                      </tr>
                    )}
                    {insurancePremium > 0 && (
                      <tr>
                        <td className="py-3 text-[#1C1520]">Declared-Value Transit Insurance</td>
                        <td className="py-3 text-right font-mono-tabular text-xs text-[#5C5162]">
                          Cover ₹{shipment.declaredValue || 0}
                        </td>
                        <td className="py-3 text-right font-mono-tabular text-[#1C1520]">
                          ₹{insurancePremium}
                        </td>
                      </tr>
                    )}
                    <tr>
                      <td className="py-3 text-[#5C5162]">Taxable Subtotal</td>
                      <td className="py-3 text-right text-xs text-[#8C8092]">SAC 996812</td>
                      <td className="py-3 text-right font-mono-tabular font-medium text-[#1C1520]">
                        ₹{breakdown.subtotal}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 text-[#5C5162]">IGST / CGST+SGST (18%)</td>
                      <td className="py-3 text-right font-mono-tabular text-xs text-[#8C8092]">18.0%</td>
                      <td className="py-3 text-right font-mono-tabular text-[#1C1520]">
                        ₹{breakdown.gstAmount}
                      </td>
                    </tr>
                    <tr className="bg-[#FDF2F7]/70">
                      <td className="py-3.5 px-3 font-display font-bold text-[#1C1520] rounded-l-xl">
                        Total Paid
                      </td>
                      <td className="py-3.5 text-right text-xs font-medium text-[#831843]">
                        INR
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono-tabular font-bold text-lg text-[#C02669] rounded-r-xl">
                        ₹{breakdown.totalCharge}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
