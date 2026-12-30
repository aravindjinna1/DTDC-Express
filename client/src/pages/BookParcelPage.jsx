import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Calculator,
  CalendarClock,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Globe2,
  MapPin,
  Package,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Upload,
  Wallet,
} from 'lucide-react';
import { api, extractErrorMessage } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import PrintableWaybillModal from '../components/PrintableWaybillModal.jsx';
import BoxOptimizerPanel from '../components/BoxOptimizerPanel.jsx';
import CustomsAssistantPanel from '../components/CustomsAssistantPanel.jsx';
import PlaceAutocompleteInput from '../components/PlaceAutocompleteInput.jsx';
import { calculateInsurancePremium } from '@shared/logisticsIntelligence.js';
import {
  BULK_CSV_SAMPLE,
  DOMESTIC_SERVICE_TYPES,
  INTERNATIONAL_SERVICE_TYPES,
  isInternationalCountry,
  PARCEL_TYPES,
  parseBulkShipmentCsv,
  PICKUP_SLOTS,
  SUPPORTED_COUNTRIES,
} from '@shared/shippingRules.js';

const EMPTY_ADDR = {
  contactName: '',
  phone: '',
  line1: '',
  line2: '',
  city: '',
  state: '',
  postalCode: '',
  country: 'India',
};

export default function BookParcelPage() {
  const { user, authReady } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialCountryParam = searchParams.get('country') || 'India';
  const initialCountryMeta = SUPPORTED_COUNTRIES.find(
    (c) => c.name.toLowerCase() === initialCountryParam.toLowerCase()
  );
  const initialServiceParam = searchParams.get('service');
  const initialIsIntl = isInternationalCountry(initialCountryParam);

  const [bookingMode, setBookingMode] = useState('single');
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [pickupAddress, setPickupAddress] = useState({
    ...EMPTY_ADDR,
    contactName: user?.name || '',
    phone: user?.phone || '',
  });
  const [deliveryAddress, setDeliveryAddress] = useState({
    ...EMPTY_ADDR,
    country: initialCountryMeta ? initialCountryMeta.name : 'India',
    city: initialIsIntl && initialCountryMeta?.sampleCity ? initialCountryMeta.sampleCity : '',
    state: initialIsIntl && initialCountryMeta?.sampleState ? initialCountryMeta.sampleState : '',
    postalCode:
      initialIsIntl && initialCountryMeta?.samplePostalCode
        ? initialCountryMeta.samplePostalCode
        : '',
  });
  const [parcelType, setParcelType] = useState('Electronics');
  const [serviceType, setServiceType] = useState(
    initialIsIntl
      ? INTERNATIONAL_SERVICE_TYPES.includes(initialServiceParam)
        ? initialServiceParam
        : 'International Air'
      : DOMESTIC_SERVICE_TYPES.includes(initialServiceParam)
        ? initialServiceParam
        : 'Express'
  );
  const [weightKg, setWeightKg] = useState('1.5');
  const [dimensions, setDimensions] = useState({ lengthCm: '28', widthCm: '20', heightCm: '12' });
  const [pickupSchedule, setPickupSchedule] = useState({
    date: new Date().toISOString().slice(0, 10),
    slot: PICKUP_SLOTS[0],
  });
  const [handlingInstructions, setHandlingInstructions] = useState('');

  const [originServiceability, setOriginServiceability] = useState(null);
  const [destServiceability, setDestServiceability] = useState(null);

  const [quote, setQuote] = useState(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmedShipment, setConfirmedShipment] = useState(null);
  const [printShipment, setPrintShipment] = useState(null);
  const [boxPreset, setBoxPreset] = useState('');
  const [customsData, setCustomsData] = useState({
    hsCode: '8471.30',
    exportReason: 'Commercial Sample',
    contentsDescription: '',
    checklistConfirmed: false,
  });
  const [includeInsurance, setIncludeInsurance] = useState(false);
  const [declaredValue, setDeclaredValue] = useState('5000');
  const [payWithWallet, setPayWithWallet] = useState(false);
  const [walletBalance, setWalletBalance] = useState(0);

  // Bulk CSV state
  const [csvText, setCsvText] = useState('');
  const [csvPreview, setCsvPreview] = useState(null);
  const [bulkResult, setBulkResult] = useState(null);
  const [bulkSubmitting, setBulkSubmitting] = useState(false);
  const [bulkError, setBulkError] = useState('');

  const isInternationalRoute =
    isInternationalCountry(pickupAddress.country) ||
    isInternationalCountry(deliveryAddress.country);
  const routeServiceTiers = isInternationalRoute
    ? INTERNATIONAL_SERVICE_TYPES
    : DOMESTIC_SERVICE_TYPES;

  useEffect(() => {
    if (!user) return;
    setPickupAddress((prev) => ({
      ...prev,
      contactName: prev.contactName || user.name || '',
      phone: prev.phone || user.phone || '',
    }));

    if (user.role === 'customer' || user.role === 'admin') {
      api
        .get('/addresses')
        .then(({ data }) => setSavedAddresses(data.addresses || []))
        .catch(() => {});
      api
        .get('/features/wallet')
        .then(({ data }) => setWalletBalance(Number(data.balance || 0)))
        .catch(() => {});
    }
  }, [user]);

  useEffect(() => {
    const pin = pickupAddress.postalCode.trim();
    if (pin.length < 3) {
      setOriginServiceability(null);
      return;
    }
    const timer = setTimeout(() => {
      api
        .get('/shipments/serviceability', {
          params: { postalCode: pin, country: pickupAddress.country || 'India' },
        })
        .then(({ data }) => setOriginServiceability(data.serviceability))
        .catch(() => {});
    }, 220);
    return () => clearTimeout(timer);
  }, [pickupAddress.postalCode, pickupAddress.country]);

  useEffect(() => {
    const pin = deliveryAddress.postalCode.trim();
    if (pin.length < 3) {
      setDestServiceability(null);
      return;
    }
    const timer = setTimeout(() => {
      api
        .get('/shipments/serviceability', {
          params: { postalCode: pin, country: deliveryAddress.country || 'India' },
        })
        .then(({ data }) => setDestServiceability(data.serviceability))
        .catch(() => {});
    }, 220);
    return () => clearTimeout(timer);
  }, [deliveryAddress.postalCode, deliveryAddress.country]);

  function isServiceTierBlocked(tier) {
    if (isInternationalRoute) {
      return !INTERNATIONAL_SERVICE_TYPES.includes(tier);
    }
    if (originServiceability?.serviceable && !originServiceability.supportedServices.includes(tier)) {
      return true;
    }
    if (destServiceability?.serviceable && !destServiceability.supportedServices.includes(tier)) {
      return true;
    }
    return false;
  }

  function handleDeliveryCountryChange(nextCountry) {
    const meta = SUPPORTED_COUNTRIES.find((c) => c.name === nextCountry);
    const intl = isInternationalCountry(nextCountry);
    setDeliveryAddress((prev) => ({
      ...prev,
      country: nextCountry,
      city: intl && meta?.sampleCity && !prev.city ? meta.sampleCity : !intl && prev.country !== 'India' ? '' : prev.city,
      state: intl && meta?.sampleState && !prev.state ? meta.sampleState : !intl && prev.country !== 'India' ? '' : prev.state,
      postalCode:
        intl && meta?.samplePostalCode && !prev.postalCode
          ? meta.samplePostalCode
          : !intl && prev.country !== 'India'
            ? ''
            : prev.postalCode,
    }));
    setServiceType((prev) => {
      if (intl) {
        return INTERNATIONAL_SERVICE_TYPES.includes(prev) ? prev : 'International Air';
      }
      return DOMESTIC_SERVICE_TYPES.includes(prev) ? prev : 'Express';
    });
  }

  function applySavedAddress(addressId, target) {
    const found = savedAddresses.find((a) => String(a._id) === addressId);
    if (!found) return;
    const mapped = {
      contactName: found.contactName,
      phone: found.phone,
      line1: found.line1,
      line2: found.line2 || '',
      city: found.city,
      state: found.state,
      postalCode: found.postalCode,
      country: found.country || 'India',
    };
    if (target === 'pickup') setPickupAddress(mapped);
    else setDeliveryAddress(mapped);
  }

  async function handleCalculateQuote() {
    setError('');
    if (!pickupAddress.city.trim() || !deliveryAddress.city.trim()) {
      setError('Please enter both origin city and destination city to calculate charges.');
      return;
    }
    setQuoteLoading(true);
    try {
      const { data } = await api.post('/shipments/quote', {
        pickupAddress,
        deliveryAddress,
        weightKg: Number(weightKg),
        dimensions: {
          lengthCm: Number(dimensions.lengthCm),
          widthCm: Number(dimensions.widthCm),
          heightCm: Number(dimensions.heightCm),
        },
        serviceType,
        parcelType,
      });
      setQuote(data.quote);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setQuoteLoading(false);
    }
  }

  async function handleConfirmBooking(e) {
    e.preventDefault();
    setError('');
    if (!user) {
      navigate('/auth?redirect=/book');
      return;
    }
    if (user.role === 'staff') {
      setError('Operations staff accounts cannot book customer parcels. Sign in as a customer.');
      return;
    }
    if (originServiceability && !originServiceability.serviceable) {
      setError(`Origin pin code issue: ${originServiceability.message}`);
      return;
    }
    if (destServiceability && !destServiceability.serviceable) {
      setError(`Delivery pin code issue: ${destServiceability.message}`);
      return;
    }

    setSubmitting(true);
    try {
      const { data } = await api.post('/shipments', {
        pickupAddress,
        deliveryAddress,
        parcelType,
        serviceType,
        weightKg: Number(weightKg),
        dimensions: {
          lengthCm: Number(dimensions.lengthCm),
          widthCm: Number(dimensions.widthCm),
          heightCm: Number(dimensions.heightCm),
        },
        pickupSchedule,
        handlingInstructions,
        boxPreset,
        includeInsurance,
        declaredValue: includeInsurance || isInternationalRoute ? Number(declaredValue || 0) : 0,
        payWithWallet,
        customsData: isInternationalRoute ? customsData : undefined,
      });
      setConfirmedShipment(data.shipment);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  function handleDownloadSampleCsv() {
    const blob = new Blob([BULK_CSV_SAMPLE], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'dtdc-bulk-booking-sample.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function handleCsvFileUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBulkError('');
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setCsvText(text);
      setCsvPreview(parseBulkShipmentCsv(text));
    };
    reader.readAsText(file);
  }

  function handleValidateCsv() {
    setBulkError('');
    setBulkResult(null);
    const parsed = parseBulkShipmentCsv(csvText);
    setCsvPreview(parsed);
  }

  async function handleSubmitBulkCsv() {
    setBulkError('');
    if (!user || user.role === 'staff') {
      setBulkError('Please sign in with a customer account to book bulk shipments.');
      return;
    }
    const parsed = parseBulkShipmentCsv(csvText);
    setCsvPreview(parsed);
    if (parsed.errors.length > 0 || parsed.validRows.length === 0) {
      setBulkError('Resolve the highlighted CSV row issues before confirming bulk dispatch.');
      return;
    }

    setBulkSubmitting(true);
    try {
      const { data } = await api.post('/shipments/bulk', { csvText });
      setBulkResult(data.shipments || []);
    } catch (err) {
      setBulkError(extractErrorMessage(err));
    } finally {
      setBulkSubmitting(false);
    }
  }

  if (!authReady) {
    return (
      <main className="max-w-3xl mx-auto px-6 py-16 text-center">
        <div className="bg-white dark:bg-[#3B3E48] rounded-3xl p-10 shadow-card">
          <p className="text-sm text-[#5C5162] dark:text-[#D8D6E0]">Loading booking desk...</p>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="max-w-3xl mx-auto px-6 py-16">
        <div className="bg-white dark:bg-[#3B3E48] rounded-3xl p-10 shadow-card text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#FDF2F7] dark:bg-[#543247] text-[#C02669] dark:text-[#F472B6] flex items-center justify-center mx-auto">
            <Package className="w-6 h-6" aria-hidden="true" />
          </div>
          <h1 className="font-display text-2xl font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-5">
            Sign in to schedule a parcel pickup
          </h1>
          <p className="mt-2 text-sm text-[#5C5162] dark:text-[#D8D6E0] max-w-md mx-auto">
            Customer accounts store your booking receipts, saved addresses, and live waybill history.
            Use the instant Customer Demo on the sign-in screen or create your own account.
          </p>
          <div className="mt-7 flex items-center justify-center gap-4">
            <Link
              to="/auth?redirect=/book"
              className="px-6 py-3 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-sm font-semibold shadow-magenta-btn"
            >
              Sign In or Register
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (confirmedShipment) {
    return (
      <main className="max-w-3xl mx-auto px-6 py-14">
        <div className="bg-white dark:bg-[#3B3E48] rounded-3xl p-8 lg:p-11 shadow-card">
          <div className="flex items-center gap-3 text-[#15803D] dark:text-[#4ADE80]">
            <CheckCircle2 className="w-7 h-7 shrink-0" aria-hidden="true" />
            <span className="font-display text-sm font-semibold">Booking Confirmed &amp; Waybill Issued</span>
          </div>
          <h1 className="font-display text-3xl font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-4">
            Pickup scheduled for your parcel
          </h1>
          <p className="mt-2 text-sm text-[#5C5162] dark:text-[#D8D6E0]">
            Keep this tracking reference handy or print the barcode airwaybill and GST invoice below.
          </p>

          <div className="mt-7 bg-[#FDF2F7] dark:bg-[#543247] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#831843] dark:text-[#F9A8D4]">Generated Tracking ID</p>
              <p className="font-mono-tabular text-2xl lg:text-3xl font-bold text-[#C02669] dark:text-[#F472B6] mt-1">
                {confirmedShipment.trackingId}
              </p>
              {confirmedShipment.pickupSchedule?.date && (
                <p className="text-xs text-[#831843] dark:text-[#F9A8D4] mt-1.5">
                  Pickup Window: {confirmedShipment.pickupSchedule.date} ·{' '}
                  {confirmedShipment.pickupSchedule.slot}
                </p>
              )}
            </div>
            <div className="text-left sm:text-right">
              <p className="text-xs text-[#831843] dark:text-[#F9A8D4]">Total Estimated Charge</p>
              <p className="font-display text-2xl font-bold text-[#1C1520] dark:text-[#F5F2F7] tabular-nums mt-0.5">
                ₹{confirmedShipment.estimatedCharge}
              </p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-5 bg-[#FAF8FA] dark:bg-[#363943] rounded-2xl p-5 text-sm">
            <div>
              <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6]">Pickup From</p>
              <p className="font-semibold text-[#1C1520] dark:text-[#F5F2F7] mt-1">
                {confirmedShipment.pickupAddress.contactName}
              </p>
              <p className="text-[#5C5162] dark:text-[#D8D6E0]">
                {confirmedShipment.pickupAddress.line1}, {confirmedShipment.pickupAddress.city}{' '}
                {confirmedShipment.pickupAddress.postalCode}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6]">Deliver To</p>
              <p className="font-semibold text-[#1C1520] dark:text-[#F5F2F7] mt-1">
                {confirmedShipment.deliveryAddress.contactName}
              </p>
              <p className="text-[#5C5162] dark:text-[#D8D6E0]">
                {confirmedShipment.deliveryAddress.line1}, {confirmedShipment.deliveryAddress.city}{' '}
                {confirmedShipment.deliveryAddress.postalCode}
              </p>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setPrintShipment(confirmedShipment)}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#1C1520] dark:bg-[#F5F2F7] hover:bg-[#312538] dark:hover:bg-[#E4DCEB] text-white dark:text-[#23252C] text-sm font-semibold shadow-soft-btn cursor-pointer"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              <span>Print Label &amp; GST Invoice</span>
            </button>
            <Link
              to={`/track/${confirmedShipment.trackingId}`}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-sm font-semibold shadow-magenta-btn"
            >
              <span>Track Shipment Now</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <Link
              to="/dashboard"
              className="px-5 py-3 rounded-xl bg-[#FAF8FA] dark:bg-[#363943] text-[#1C1520] dark:text-[#F5F2F7] text-sm font-semibold shadow-soft-btn hover:text-[#C02669] dark:hover:text-[#F472B6]"
            >
              View My Shipments
            </Link>
            <button
              type="button"
              onClick={() => {
                setConfirmedShipment(null);
                setQuote(null);
              }}
              className="px-4 py-3 text-sm font-medium text-[#5C5162] dark:text-[#D8D6E0] hover:text-[#1C1520] dark:hover:text-[#F5F2F7] cursor-pointer"
            >
              Book Another
            </button>
          </div>
        </div>

        {printShipment && (
          <PrintableWaybillModal shipment={printShipment} onClose={() => setPrintShipment(null)} />
        )}
      </main>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-6 py-10 lg:py-12">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 mb-8">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-[#C02669] dark:text-[#F472B6]">New Shipment Booking</p>
          <h1 className="font-display text-3xl font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-1 tracking-tight">
            Book a parcel pickup
          </h1>
          <p className="mt-1.5 text-sm text-[#5C5162] dark:text-[#D8D6E0]">
            Verify postal serviceability, select a pickup time slot, or dispatch up to 25 parcels via CSV.
          </p>
        </div>

        {/* Single vs Bulk Mode Switch */}
        <div className="inline-flex bg-white dark:bg-[#3B3E48] rounded-2xl p-1.5 shadow-card self-start">
          <button
            type="button"
            onClick={() => setBookingMode('single')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
              bookingMode === 'single'
                ? 'bg-[#C02669] text-white shadow-soft-btn'
                : 'text-[#5C5162] dark:text-[#D8D6E0] hover:text-[#1C1520] dark:hover:text-[#F5F2F7]'
            }`}
          >
            <Package className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Single Parcel</span>
          </button>
          <button
            type="button"
            onClick={() => setBookingMode('bulk')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
              bookingMode === 'bulk'
                ? 'bg-[#C02669] text-white shadow-soft-btn'
                : 'text-[#5C5162] dark:text-[#D8D6E0] hover:text-[#1C1520] dark:hover:text-[#F5F2F7]'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Bulk CSV Upload</span>
          </button>
        </div>
      </div>

      {bookingMode === 'bulk' ? (
        <div className="space-y-7">
          {bulkResult ? (
            <section className="bg-white dark:bg-[#3B3E48] rounded-3xl p-8 shadow-card">
              <div className="flex items-center gap-2.5 text-[#15803D] dark:text-[#4ADE80]">
                <CheckCircle2 className="w-6 h-6 shrink-0" aria-hidden="true" />
                <span className="font-display font-bold text-sm">
                  Bulk Dispatch Confirmed ({bulkResult.length} parcels booked)
                </span>
              </div>
              <h2 className="font-display text-2xl font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-3">
                Generated Bulk Waybills
              </h2>
              <div className="mt-5 overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-[#FAF8FA] dark:bg-[#363943] text-xs font-semibold text-[#5C5162] dark:text-[#D8D6E0]">
                      <th className="py-3 px-4">Tracking ID</th>
                      <th className="py-3 px-4">Route</th>
                      <th className="py-3 px-4">Service &amp; Slot</th>
                      <th className="py-3 px-4 text-right">Charge</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/5 dark:divide-white/10">
                    {bulkResult.map((s) => (
                      <tr key={s._id}>
                        <td className="py-3 px-4 font-mono-tabular font-bold text-[#C02669] dark:text-[#F472B6]">
                          {s.trackingId}
                        </td>
                        <td className="py-3 px-4 text-[#1C1520] dark:text-[#F5F2F7]">
                          {s.pickupAddress.city} &rarr; {s.deliveryAddress.city}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#5C5162] dark:text-[#D8D6E0]">
                          {s.serviceType} · {s.pickupSchedule?.date} ({s.pickupSchedule?.slot})
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-[#1C1520] dark:text-[#F5F2F7]">
                          ₹{s.estimatedCharge}
                        </td>
                        <td className="py-3 px-4 text-right space-x-3 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setPrintShipment(s)}
                            className="text-xs font-semibold text-[#1C1520] dark:text-[#F5F2F7] hover:text-[#C02669] dark:hover:text-[#F472B6] cursor-pointer"
                          >
                            Print Label
                          </button>
                          <Link
                            to={`/track/${s.trackingId}`}
                            className="text-xs font-semibold text-[#C02669] dark:text-[#F472B6] hover:underline"
                          >
                            Track
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  to="/dashboard"
                  className="px-5 py-2.5 rounded-xl bg-[#C02669] text-white text-sm font-semibold shadow-magenta-btn"
                >
                  Open My Shipments
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setBulkResult(null);
                    setCsvPreview(null);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-[#FAF8FA] dark:bg-[#363943] text-[#1C1520] dark:text-[#F5F2F7] text-sm font-semibold shadow-soft-btn cursor-pointer"
                >
                  Upload Another CSV
                </button>
              </div>
            </section>
          ) : (
            <section className="bg-white dark:bg-[#3B3E48] rounded-3xl p-7 lg:p-8 shadow-card space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7]">
                    Batch Manifest Upload (Max 25 Parcels)
                  </h2>
                  <p className="text-xs text-[#5C5162] dark:text-[#D8D6E0] mt-1">
                    Download the template CSV, upload your filled sheet or paste rows directly below.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleDownloadSampleCsv}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FAF8FA] dark:bg-[#363943] hover:bg-[#F3EEF2] dark:hover:bg-[#525766] text-[#1C1520] dark:text-[#F5F2F7] text-xs font-semibold shadow-soft-btn cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Download Sample CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCsvText(BULK_CSV_SAMPLE);
                      setCsvPreview(parseBulkShipmentCsv(BULK_CSV_SAMPLE));
                      setBulkError('');
                    }}
                    className="px-4 py-2 rounded-xl bg-[#FDF2F7] dark:bg-[#543247] hover:bg-[#FCE7F3] dark:hover:bg-[#5F3A51] text-[#C02669] dark:text-[#F472B6] text-xs font-semibold cursor-pointer"
                  >
                    Load Sample Rows
                  </button>
                </div>
              </div>

              <div className="bg-[#FAF8FA] dark:bg-[#363943] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <Upload className="w-5 h-5 text-[#C02669] dark:text-[#F472B6]" aria-hidden="true" />
                  <div>
                    <label htmlFor="bulk-csv-file" className="text-sm font-semibold text-[#1C1520] dark:text-[#F5F2F7] block">
                      Select a .csv manifest file
                    </label>
                    <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6]">
                      Validates postal serviceability, weights, dimensions, and service tiers automatically.
                    </p>
                  </div>
                </div>
                <input
                  id="bulk-csv-file"
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvFileUpload}
                  className="text-xs text-[#5C5162] dark:text-[#D8D6E0] file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-white dark:file:bg-[#3B3E48] file:text-[#1C1520] dark:file:text-[#F5F2F7] file:shadow-soft-btn cursor-pointer"
                />
              </div>

              <div>
                <label htmlFor="bulk-csv-textarea" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                  CSV Data Preview / Editor
                </label>
                <textarea
                  id="bulk-csv-textarea"
                  rows={6}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder="Paste CSV header and parcel rows here, or click Load Sample Rows..."
                  className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/30 rounded-2xl p-4 font-mono-tabular text-xs text-[#1C1520] dark:text-[#F5F2F7] placeholder:text-[#8C8092] dark:placeholder:text-[#B8BAC6] outline-none"
                />
              </div>

              {bulkError && (
                <p role="alert" className="text-sm text-[#B91C1C] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#593036] rounded-xl px-4 py-3">
                  {bulkError}
                </p>
              )}

              {csvPreview && (
                <div className="space-y-4">
                  {csvPreview.errors.length > 0 && (
                    <div className="bg-[#FEF2F2] dark:bg-[#593036] rounded-2xl p-4 space-y-1.5 text-xs text-[#B91C1C] dark:text-[#FCA5A5]">
                      <p className="font-semibold">
                        Validation Notices ({csvPreview.errors.length})
                      </p>
                      {csvPreview.errors.map((err, i) => (
                        <p key={`${err.row}-${i}`}>
                          {err.row > 0 ? `Row ${err.row}: ` : ''}
                          {err.message}
                        </p>
                      ))}
                    </div>
                  )}

                  {csvPreview.validRows.length > 0 && (
                    <div className="bg-[#FAF8FA] dark:bg-[#363943] rounded-2xl p-5">
                      <p className="text-xs font-semibold text-[#15803D] dark:text-[#4ADE80] mb-3">
                        Ready to Book: {csvPreview.validRows.length} valid parcel(s)
                      </p>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="text-[#8C8092] dark:text-[#B8BAC6] border-b border-black/10 dark:border-white/10">
                              <th className="py-2 pr-3">Row</th>
                              <th className="py-2 pr-3">Origin &rarr; Destination</th>
                              <th className="py-2 pr-3">Category / Weight</th>
                              <th className="py-2 pr-3">Service</th>
                              <th className="py-2">Pickup Slot</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-black/5 dark:divide-white/10">
                            {csvPreview.validRows.map((row) => (
                              <tr key={row.rowNumber}>
                                <td className="py-2 pr-3 font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7]">#{row.rowNumber}</td>
                                <td className="py-2 pr-3 font-medium text-[#1C1520] dark:text-[#F5F2F7]">
                                  {row.pickupAddress.city} ({row.pickupAddress.postalCode}) &rarr;{' '}
                                  {row.deliveryAddress.city} ({row.deliveryAddress.postalCode})
                                </td>
                                <td className="py-2 pr-3 font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7]">
                                  {row.parcelType} · {row.weightKg} kg
                                </td>
                                <td className="py-2 pr-3 text-[#5C5162] dark:text-[#D8D6E0]">{row.serviceType}</td>
                                <td className="py-2 text-[#5C5162] dark:text-[#D8D6E0]">
                                  {row.pickupSchedule.date} · {row.pickupSchedule.slot}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleValidateCsv}
                  className="px-5 py-3 rounded-xl bg-[#FDF2F7] dark:bg-[#543247] hover:bg-[#FCE7F3] dark:hover:bg-[#5F3A51] text-[#C02669] dark:text-[#F472B6] text-sm font-semibold cursor-pointer"
                >
                  Validate &amp; Preview Rows
                </button>
                <button
                  type="button"
                  disabled={bulkSubmitting}
                  onClick={handleSubmitBulkCsv}
                  className="px-6 py-3 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-sm font-semibold shadow-magenta-btn disabled:opacity-60 cursor-pointer"
                >
                  {bulkSubmitting ? 'Booking Batch...' : 'Book Valid Parcels'}
                </button>
              </div>
            </section>
          )}
        </div>
      ) : (
        <form onSubmit={handleConfirmBooking} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 space-y-7">
            {/* Pickup Section */}
            <section className="bg-white dark:bg-[#3B3E48] rounded-3xl p-7 shadow-card">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
                <div className="flex items-center gap-2.5">
                  <MapPin className="w-5 h-5 text-[#C02669] dark:text-[#F472B6]" aria-hidden="true" />
                  <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7]">Pickup Address</h2>
                </div>
                {savedAddresses.length > 0 && (
                  <div>
                    <label htmlFor="pickup-saved-select" className="sr-only">
                      Fill pickup from saved address
                    </label>
                    <select
                      id="pickup-saved-select"
                      defaultValue=""
                      onChange={(e) => applySavedAddress(e.target.value, 'pickup')}
                      className="bg-[#FDF2F7] dark:bg-[#543247] text-[#831843] dark:text-[#F9A8D4] text-xs font-semibold rounded-xl px-3.5 py-2 outline-none cursor-pointer"
                    >
                      <option value="">Fill from saved addresses...</option>
                      {savedAddresses.map((addr) => (
                        <option key={addr._id} value={addr._id}>
                          {addr.label} — {addr.city}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="pk-name" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                    Sender Name *
                  </label>
                  <input
                    id="pk-name"
                    type="text"
                    required
                    value={pickupAddress.contactName}
                    onChange={(e) => setPickupAddress({ ...pickupAddress, contactName: e.target.value })}
                    className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/30 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="pk-phone" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                    Sender Phone *
                  </label>
                  <input
                    id="pk-phone"
                    type="tel"
                    required
                    value={pickupAddress.phone}
                    onChange={(e) => setPickupAddress({ ...pickupAddress, phone: e.target.value })}
                    className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/30 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="pk-line1" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                    Street Address / Locality *
                  </label>
                  <PlaceAutocompleteInput
                    id="pk-line1"
                    type="address"
                    country={pickupAddress.country || 'India'}
                    required
                    value={pickupAddress.line1}
                    onChange={(val) =>
                      setPickupAddress((prev) => ({ ...prev, line1: val, coordinates: undefined }))
                    }
                    onSelect={(item) =>
                      setPickupAddress((prev) => ({
                        ...prev,
                        line1: item.line1 || item.label || prev.line1,
                        city: item.city || prev.city,
                        state: item.state || prev.state,
                        postalCode: item.postalCode || prev.postalCode,
                        coordinates: { lat: item.lat, lon: item.lon },
                      }))
                    }
                    placeholder="House/Flat no., Street, Locality"
                    className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/30 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] placeholder:text-[#8C8092] dark:placeholder:text-[#B8BAC6] outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="pk-city" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                    City *
                  </label>
                  <PlaceAutocompleteInput
                    id="pk-city"
                    type="city"
                    country={pickupAddress.country || 'India'}
                    required
                    value={pickupAddress.city}
                    onChange={(val) =>
                      setPickupAddress((prev) => ({ ...prev, city: val, coordinates: undefined }))
                    }
                    onSelect={(item) =>
                      setPickupAddress((prev) => ({
                        ...prev,
                        city: item.city || item.label,
                        state: item.state || prev.state,
                        postalCode: item.postalCode || prev.postalCode,
                        coordinates: { lat: item.lat, lon: item.lon },
                      }))
                    }
                    placeholder="e.g. Hyderabad"
                    className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/30 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] placeholder:text-[#8C8092] dark:placeholder:text-[#B8BAC6] outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="pk-state" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                      State *
                    </label>
                    <input
                      id="pk-state"
                      type="text"
                      required
                      value={pickupAddress.state}
                      onChange={(e) => setPickupAddress({ ...pickupAddress, state: e.target.value })}
                      placeholder="Karnataka"
                      className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/30 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] placeholder:text-[#8C8092] dark:placeholder:text-[#B8BAC6] outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="pk-pin" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                      Pin Code *
                    </label>
                    <input
                      id="pk-pin"
                      type="text"
                      required
                      value={pickupAddress.postalCode}
                      onChange={(e) => setPickupAddress({ ...pickupAddress, postalCode: e.target.value })}
                      placeholder="560038"
                      className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/30 rounded-xl px-3.5 py-2.5 text-sm font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] placeholder:text-[#8C8092] dark:placeholder:text-[#B8BAC6] outline-none"
                    />
                  </div>
                </div>
              </div>

              {originServiceability && (
                <div
                  className={`mt-4 rounded-xl px-4 py-2.5 text-xs flex items-center gap-2 ${
                    originServiceability.serviceable
                      ? 'bg-[#F0FDF4] dark:bg-[#2B4C3C] text-[#15803D] dark:text-[#4ADE80]'
                      : 'bg-[#FEF2F2] dark:bg-[#593036] text-[#B91C1C] dark:text-[#FCA5A5]'
                  }`}
                >
                  {originServiceability.serviceable ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    <span className="font-mono-tabular font-semibold">
                      {originServiceability.hubCode}
                    </span>{' '}
                    · {originServiceability.message}
                  </span>
                </div>
              )}
            </section>

            {/* Delivery Section */}
            <section className="bg-white dark:bg-[#3B3E48] rounded-3xl p-7 shadow-card">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
                <div className="flex items-center gap-2.5">
                  <MapPin className="w-5 h-5 text-[#1C1520] dark:text-[#F5F2F7]" aria-hidden="true" />
                  <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7]">Delivery Address</h2>
                </div>
                {savedAddresses.length > 0 && (
                  <div>
                    <label htmlFor="delivery-saved-select" className="sr-only">
                      Fill delivery from saved address
                    </label>
                    <select
                      id="delivery-saved-select"
                      defaultValue=""
                      onChange={(e) => applySavedAddress(e.target.value, 'delivery')}
                      className="bg-[#FDF2F7] dark:bg-[#543247] text-[#831843] dark:text-[#F9A8D4] text-xs font-semibold rounded-xl px-3.5 py-2 outline-none cursor-pointer"
                    >
                      <option value="">Fill from saved addresses...</option>
                      {savedAddresses.map((addr) => (
                        <option key={addr._id} value={addr._id}>
                          {addr.label} — {addr.city}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="dl-name" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                    Recipient Name *
                  </label>
                  <input
                    id="dl-name"
                    type="text"
                    required
                    value={deliveryAddress.contactName}
                    onChange={(e) => setDeliveryAddress({ ...deliveryAddress, contactName: e.target.value })}
                    className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/30 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="dl-phone" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                    Recipient Phone *
                  </label>
                  <input
                    id="dl-phone"
                    type="tel"
                    required
                    value={deliveryAddress.phone}
                    onChange={(e) => setDeliveryAddress({ ...deliveryAddress, phone: e.target.value })}
                    className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/30 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="dl-line1" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                    Street Address / Locality *
                  </label>
                  <PlaceAutocompleteInput
                    id="dl-line1"
                    type="address"
                    country={deliveryAddress.country || 'India'}
                    required
                    value={deliveryAddress.line1}
                    onChange={(val) =>
                      setDeliveryAddress((prev) => ({ ...prev, line1: val, coordinates: undefined }))
                    }
                    onSelect={(item) =>
                      setDeliveryAddress((prev) => ({
                        ...prev,
                        line1: item.line1 || item.label || prev.line1,
                        city: item.city || prev.city,
                        state: item.state || prev.state,
                        postalCode: item.postalCode || prev.postalCode,
                        coordinates: { lat: item.lat, lon: item.lon },
                      }))
                    }
                    placeholder="Building, Street, Area"
                    className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/30 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] placeholder:text-[#8C8092] dark:placeholder:text-[#B8BAC6] outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="dl-country" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                    Destination Country *
                  </label>
                  <select
                    id="dl-country"
                    value={deliveryAddress.country}
                    onChange={(e) => handleDeliveryCountryChange(e.target.value)}
                    className="w-full bg-[#FDF2F7] dark:bg-[#543247] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/30 rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#831843] dark:text-[#F9A8D4] outline-none"
                  >
                    {SUPPORTED_COUNTRIES.map((c) => (
                      <option key={c.code} value={c.name}>
                        {c.name === 'India' ? 'India (Domestic)' : `${c.name} — ${c.gatewayLabel}`}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="dl-city" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                    City *
                  </label>
                  <PlaceAutocompleteInput
                    id="dl-city"
                    type="city"
                    country={deliveryAddress.country || 'India'}
                    required
                    value={deliveryAddress.city}
                    onChange={(val) =>
                      setDeliveryAddress((prev) => ({ ...prev, city: val, coordinates: undefined }))
                    }
                    onSelect={(item) =>
                      setDeliveryAddress((prev) => ({
                        ...prev,
                        city: item.city || item.label,
                        state: item.state || prev.state,
                        postalCode: item.postalCode || prev.postalCode,
                        coordinates: { lat: item.lat, lon: item.lon },
                      }))
                    }
                    placeholder={isInternationalRoute ? 'e.g. Singapore' : 'e.g. Bengaluru'}
                    className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/30 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] placeholder:text-[#8C8092] dark:placeholder:text-[#B8BAC6] outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="dl-state" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                    State / Region *
                  </label>
                  <input
                    id="dl-state"
                    type="text"
                    required
                    value={deliveryAddress.state}
                    onChange={(e) => setDeliveryAddress({ ...deliveryAddress, state: e.target.value })}
                    placeholder={isInternationalRoute ? 'Central Region' : 'Maharashtra'}
                    className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/30 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] placeholder:text-[#8C8092] dark:placeholder:text-[#B8BAC6] outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="dl-pin" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                    Postal / Pin Code *
                  </label>
                  <input
                    id="dl-pin"
                    type="text"
                    required
                    value={deliveryAddress.postalCode}
                    onChange={(e) => setDeliveryAddress({ ...deliveryAddress, postalCode: e.target.value })}
                    placeholder={isInternationalRoute ? '018956' : '400050'}
                    className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/30 rounded-xl px-3.5 py-2.5 text-sm font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] placeholder:text-[#8C8092] dark:placeholder:text-[#B8BAC6] outline-none"
                  />
                </div>
              </div>

              {destServiceability && (
                <div
                  className={`mt-4 rounded-xl px-4 py-2.5 text-xs flex items-center gap-2 ${
                    destServiceability.serviceable
                      ? 'bg-[#F0FDF4] dark:bg-[#2B4C3C] text-[#15803D] dark:text-[#4ADE80]'
                      : 'bg-[#FEF2F2] dark:bg-[#593036] text-[#B91C1C] dark:text-[#FCA5A5]'
                  }`}
                >
                  {destServiceability.serviceable ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    <span className="font-mono-tabular font-semibold">
                      {destServiceability.hubCode}
                    </span>{' '}
                    · {destServiceability.message}
                  </span>
                </div>
              )}
            </section>

            {/* Parcel Specs & Pickup Schedule */}
            <section className="bg-white dark:bg-[#3B3E48] rounded-3xl p-7 shadow-card">
              <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7] mb-5">
                Parcel Details, Service Speed &amp; Pickup Slot
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="bk-parcel-type" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                    Contents Category
                  </label>
                  <select
                    id="bk-parcel-type"
                    value={parcelType}
                    onChange={(e) => setParcelType(e.target.value)}
                    className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/30 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                  >
                    {PARCEL_TYPES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="bk-weight" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                    Declared Weight (kg) *
                  </label>
                  <input
                    id="bk-weight"
                    type="number"
                    step="0.1"
                    min="0.1"
                    max="500"
                    required
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/30 rounded-xl px-3.5 py-2.5 text-sm font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                  />
                </div>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-4">
                <div>
                  <label htmlFor="bk-len" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                    Length (cm)
                  </label>
                  <input
                    id="bk-len"
                    type="number"
                    min="1"
                    required
                    value={dimensions.lengthCm}
                    onChange={(e) => setDimensions({ ...dimensions, lengthCm: e.target.value })}
                    className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/30 rounded-xl px-3.5 py-2.5 text-sm font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="bk-wid" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                    Width (cm)
                  </label>
                  <input
                    id="bk-wid"
                    type="number"
                    min="1"
                    required
                    value={dimensions.widthCm}
                    onChange={(e) => setDimensions({ ...dimensions, widthCm: e.target.value })}
                    className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/30 rounded-xl px-3.5 py-2.5 text-sm font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="bk-hei" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                    Height (cm)
                  </label>
                  <input
                    id="bk-hei"
                    type="number"
                    min="1"
                    required
                    value={dimensions.heightCm}
                    onChange={(e) => setDimensions({ ...dimensions, heightCm: e.target.value })}
                    className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/30 rounded-xl px-3.5 py-2.5 text-sm font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                  />
                </div>
              </div>

              <div className="mt-5">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <p className="text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0]">
                    {isInternationalRoute
                      ? 'International Freight Service Option (Air & Ocean)'
                      : 'Domestic Courier Service Option'}
                  </p>
                  {isInternationalRoute && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#C02669] dark:text-[#F472B6]">
                      <Globe2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Export customs documentation included</span>
                    </span>
                  )}
                </div>
                <div
                  className={`grid grid-cols-1 ${
                    routeServiceTiers.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'
                  } gap-3`}
                >
                  {routeServiceTiers.map((tier) => {
                    const selected = serviceType === tier;
                    const blocked = isServiceTierBlocked(tier);
                    return (
                      <button
                        key={tier}
                        type="button"
                        disabled={blocked}
                        onClick={() => setServiceType(tier)}
                        className={`p-4 rounded-2xl text-left transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                          selected
                            ? 'bg-[#FDF2F7] dark:bg-[#543247] text-[#831843] dark:text-[#F9A8D4] shadow-[0_10px_28px_-6px_rgba(192,38,105,0.25)]'
                            : 'bg-[#FAF8FA] dark:bg-[#363943] text-[#1C1520] dark:text-[#F5F2F7] hover:bg-[#F3EEF2] dark:hover:bg-[#525766]'
                        }`}
                      >
                        <p className="font-display font-bold text-sm">{tier}</p>
                        <p className="text-xs opacity-80 mt-0.5">
                          {blocked
                            ? 'Unavailable on pin route'
                            : tier === 'Standard'
                              ? 'Surface truck line-haul'
                              : tier === 'Express'
                                ? 'Priority hub & van transit'
                                : tier === 'Priority Air'
                                  ? 'Fastest domestic air uplift'
                                  : tier === 'International Air'
                                    ? '3-5 days · Customs-cleared air cargo jet'
                                    : '14-24 days · Ocean container vessel'}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Pickup Window Scheduler */}
              <div className="mt-6 pt-5 border-t border-black/5 dark:border-white/10">
                <div className="flex items-center gap-2 mb-3">
                  <CalendarClock className="w-4 h-4 text-[#C02669] dark:text-[#F472B6]" aria-hidden="true" />
                  <p className="text-xs font-semibold text-[#1C1520] dark:text-[#F5F2F7]">Preferred Pickup Schedule</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
                  <div>
                    <label htmlFor="bk-pickup-date" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                      Pickup Date
                    </label>
                    <input
                      id="bk-pickup-date"
                      type="date"
                      required
                      value={pickupSchedule.date}
                      onChange={(e) => setPickupSchedule({ ...pickupSchedule, date: e.target.value })}
                      className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/30 rounded-xl px-3.5 py-2.5 text-sm font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="bk-pickup-slot" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                      Pickup Time Slot
                    </label>
                    <select
                      id="bk-pickup-slot"
                      value={pickupSchedule.slot}
                      onChange={(e) => setPickupSchedule({ ...pickupSchedule, slot: e.target.value })}
                      className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/30 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                    >
                      {PICKUP_SLOTS.map((slot) => (
                        <option key={slot} value={slot}>
                          {slot}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="mt-5">
                <label htmlFor="bk-notes" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                  Handling Instructions (Optional)
                </label>
                <input
                  id="bk-notes"
                  type="text"
                  value={handlingInstructions}
                  onChange={(e) => setHandlingInstructions(e.target.value)}
                  placeholder="e.g. Call before arrival, keep away from moisture"
                  className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/30 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] placeholder:text-[#8C8092] dark:placeholder:text-[#B8BAC6] outline-none"
                />
              </div>
            </section>

            {/* Smart Packing Box Optimizer + Carbon Eco-Route Comparison */}
            <BoxOptimizerPanel
              origin={pickupAddress}
              destination={deliveryAddress}
              weightKg={Number(weightKg) || 1}
              serviceType={serviceType}
              isInternational={isInternationalRoute}
              onApplyBox={(rec) => {
                setDimensions({
                  lengthCm: String(rec.recommendedBox.lengthCm),
                  widthCm: String(rec.recommendedBox.widthCm),
                  heightCm: String(rec.recommendedBox.heightCm),
                });
                setWeightKg(String(rec.actualWeightKg));
                setBoxPreset(rec.recommendedBox.name);
              }}
              onSelectService={(svc) => {
                if (!isServiceTierBlocked(svc)) setServiceType(svc);
              }}
            />

            {/* Customs & Commercial Invoice Assistant for International routes */}
            {isInternationalRoute && (
              <CustomsAssistantPanel customsData={customsData} onChange={setCustomsData} />
            )}
          </div>

          {/* Sticky Charge Summary & Confirm Panel */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 bg-white dark:bg-[#3B3E48] rounded-3xl p-7 shadow-card space-y-5">
            <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7]">Booking Summary</h2>
            <p className="text-xs text-[#5C5162] dark:text-[#D8D6E0]">
              Preview your shipping quote from live rate rules before confirming dispatch.
            </p>

            <div className="bg-[#FAF8FA] dark:bg-[#363943] rounded-2xl px-4 py-3 text-xs text-[#5C5162] dark:text-[#D8D6E0]">
              <p className="font-semibold text-[#1C1520] dark:text-[#F5F2F7]">Pickup Slot</p>
              <p className="mt-0.5 font-mono-tabular">
                {pickupSchedule.date} · {pickupSchedule.slot}
              </p>
            </div>

            {/* Transit Insurance Toggle */}
            <div className="bg-[#FAF8FA] dark:bg-[#363943] rounded-2xl p-4 space-y-2.5 text-xs">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeInsurance}
                  onChange={(e) => setIncludeInsurance(e.target.checked)}
                  className="mt-0.5 accent-[#C02669]"
                />
                <span>
                  <span className="font-semibold text-[#1C1520] dark:text-[#F5F2F7] inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#C02669] dark:text-[#F472B6]" aria-hidden="true" />
                    Transit Insurance Cover
                  </span>
                  <span className="block text-[#5C5162] dark:text-[#D8D6E0] mt-0.5">
                    Protect against loss or transit damage (₹
                    {calculateInsurancePremium(Number(declaredValue) || 0)} premium).
                  </span>
                </span>
              </label>
              {(includeInsurance || isInternationalRoute) && (
                <div>
                  <label htmlFor="bk-declared-val" className="block text-[#5C5162] dark:text-[#D8D6E0] mb-1">
                    Declared Value (INR)
                  </label>
                  <input
                    id="bk-declared-val"
                    type="number"
                    min="0"
                    value={declaredValue}
                    onChange={(e) => setDeclaredValue(e.target.value)}
                    className="w-full bg-white dark:bg-[#474B57] rounded-xl px-3 py-2 text-xs font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                  />
                </div>
              )}
            </div>

            {/* Pay with Shipping Wallet Toggle */}
            <label className="bg-[#FDF2F7]/75 dark:bg-[#543247] rounded-2xl px-4 py-3 flex items-start gap-2.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={payWithWallet}
                onChange={(e) => setPayWithWallet(e.target.checked)}
                className="mt-0.5 accent-[#C02669]"
              />
              <span>
                <span className="font-semibold text-[#831843] dark:text-[#F9A8D4] inline-flex items-center gap-1">
                  <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
                  Pay with Shipping Wallet
                </span>
                <span className="block font-mono-tabular text-[#5C5162] dark:text-[#D8D6E0] mt-0.5">
                  Available balance: ₹{walletBalance.toLocaleString()}
                </span>
              </span>
            </label>

            <button
              type="button"
              onClick={handleCalculateQuote}
              disabled={quoteLoading}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#FDF2F7] dark:bg-[#543247] hover:bg-[#FCE7F3] dark:hover:bg-[#5F3A51] text-[#C02669] dark:text-[#F472B6] text-sm font-semibold shadow-soft-btn cursor-pointer"
            >
              <Calculator className="w-4 h-4" aria-hidden="true" />
              <span>{quoteLoading ? 'Calculating...' : 'Calculate Estimate'}</span>
            </button>

            {quote && (
              <div className="bg-[#FAF8FA] dark:bg-[#363943] rounded-2xl p-5 space-y-2.5 text-sm">
                <div className="flex justify-between items-baseline">
                  <span className="text-xs font-medium text-[#C02669] dark:text-[#F472B6]">{quote.zone} Zone</span>
                  <span className="font-display text-2xl font-bold text-[#1C1520] dark:text-[#F5F2F7] tabular-nums">
                    ₹{quote.totalCharge}
                  </span>
                </div>
                <p className="text-xs text-[#5C5162] dark:text-[#D8D6E0]">Est. delivery: {quote.estimatedWindow}</p>
                <div className="pt-2 space-y-1.5 text-xs text-[#5C5162] dark:text-[#D8D6E0]">
                  <div className="flex justify-between">
                    <span>Billed Weight</span>
                    <span className="font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7]">{quote.billedWeightKg} kg</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Base + Weight</span>
                    <span className="font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7]">
                      ₹{quote.baseCharge + quote.weightCharge}
                    </span>
                  </div>
                  {quote.handlingCharge > 0 && (
                    <div className="flex justify-between">
                      <span>Handling Cover</span>
                      <span className="font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7]">₹{quote.handlingCharge}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>GST (18%)</span>
                    <span className="font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7]">₹{quote.gstAmount}</span>
                  </div>
                </div>
              </div>
            )}

            {error && (
              <p role="alert" className="text-sm text-[#B91C1C] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#593036] rounded-xl px-4 py-2.5">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-sm font-semibold shadow-magenta-btn disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Confirming Booking...' : 'Confirm Booking & Generate ID'}
            </button>
          </aside>
        </form>
      )}

      {printShipment && (
        <PrintableWaybillModal shipment={printShipment} onClose={() => setPrintShipment(null)} />
      )}
    </main>
  );
}

