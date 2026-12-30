import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Calculator, MapPin, PackageCheck, Plane, Search, ShieldCheck, Ship, Truck } from 'lucide-react';
import { motion } from 'motion/react';
import { api, extractErrorMessage } from '../api/client.js';
import { FleetDioramaStage, FleetModeSelectorDeck } from '../components/FleetAnimationShowcase.jsx';
import PlaceAutocompleteInput from '../components/PlaceAutocompleteInput.jsx';
import {
  DOMESTIC_SERVICE_TYPES,
  INTERNATIONAL_SERVICE_TYPES,
  isInternationalCountry,
  PARCEL_TYPES,
  SUPPORTED_COUNTRIES,
} from '@shared/shippingRules.js';

const HERO_IMG = '/src/assets/images/hero_courier_dispatch_1796816970070.jpg';
const PARCEL_IMG = '/src/assets/images/service_express_parcel_1796816969062.jpg';
const VAN_IMG = '/src/assets/images/courier_delivery_van_1796816970649.jpg';

const SAMPLE_TRACKING_IDS = [
  { id: 'DTDC90482174K', label: 'Bengaluru to Mumbai · Out for Delivery' },
  { id: 'DTDC88410293S', label: 'Bengaluru to Singapore · International Air' },
  { id: 'DTDC88420914O', label: 'Chennai to Dubai · International Sea' },
];

const MOTION_EASE = [0.22, 1, 0.36, 1];
const CARD_VIEWPORT = { once: true, amount: 0.12 };

export default function HomePage() {
  const navigate = useNavigate();
  const [trackingQuery, setTrackingQuery] = useState('');
  const [trackingError, setTrackingError] = useState('');

  const [quoteForm, setQuoteForm] = useState({
    fromCity: 'Bengaluru',
    fromState: 'Karnataka',
    fromPostalCode: '560038',
    fromCountry: 'India',
    toCity: 'Mumbai',
    toState: 'Maharashtra',
    toPostalCode: '400050',
    toCountry: 'India',
    weightKg: '2.0',
    lengthCm: '30',
    widthCm: '22',
    heightCm: '14',
    serviceType: 'Express',
    parcelType: 'Electronics',
  });
  const [quoteResult, setQuoteResult] = useState(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState('');

  // Hero multi-modal 3D fleet controls
  const [corridorFilter, setCorridorFilter] = useState('all');
  const [cameraTargetMode, setCameraTargetMode] = useState('overview');
  const [selectedModeId, setSelectedModeId] = useState('plane');

  function handleSelectFleetMode(mode) {
    setSelectedModeId(mode.id);
    setCameraTargetMode(mode.id);
    if (mode.corridor === 'domestic' && corridorFilter === 'international') {
      setCorridorFilter('all');
    } else if (mode.corridor === 'international' && corridorFilter === 'domestic') {
      setCorridorFilter('all');
    }
  }

  const isCrossBorderQuote =
    isInternationalCountry(quoteForm.fromCountry) || isInternationalCountry(quoteForm.toCountry);
  const availableQuoteServices = isCrossBorderQuote
    ? INTERNATIONAL_SERVICE_TYPES
    : DOMESTIC_SERVICE_TYPES;

  function handleTrackSubmit(e) {
    e.preventDefault();
    const cleaned = trackingQuery.trim().toUpperCase();
    if (!cleaned || cleaned.length < 6) {
      setTrackingError('Enter a valid tracking ID (for example, DTDC90482174K).');
      return;
    }
    setTrackingError('');
    navigate(`/track/${encodeURIComponent(cleaned)}`);
  }

  async function fetchQuoteForForm(formValues) {
    setQuoteError('');
    setQuoteLoading(true);
    try {
      const { data } = await api.post('/shipments/quote', {
        pickupAddress: {
          city: formValues.fromCity,
          state: formValues.fromState,
          postalCode: formValues.fromPostalCode,
          country: formValues.fromCountry || 'India',
        },
        deliveryAddress: {
          city: formValues.toCity,
          state: formValues.toState,
          postalCode: formValues.toPostalCode,
          country: formValues.toCountry || 'India',
        },
        weightKg: Number(formValues.weightKg),
        dimensions: {
          lengthCm: Number(formValues.lengthCm),
          widthCm: Number(formValues.widthCm),
          heightCm: Number(formValues.heightCm),
        },
        serviceType: formValues.serviceType,
        parcelType: formValues.parcelType,
      });
      setQuoteResult(data.quote);
    } catch (err) {
      setQuoteError(extractErrorMessage(err));
    } finally {
      setQuoteLoading(false);
    }
  }

  async function handleEstimateSubmit(e) {
    e.preventDefault();
    await fetchQuoteForForm(quoteForm);
  }

  function handleDestinationCountryChange(nextCountry) {
    const meta = SUPPORTED_COUNTRIES.find((c) => c.name === nextCountry);
    const intl = isInternationalCountry(nextCountry);
    const updated = {
      ...quoteForm,
      toCountry: nextCountry,
      toCity: intl && meta?.sampleCity ? meta.sampleCity : !intl ? 'Mumbai' : quoteForm.toCity,
      toState: intl && meta?.sampleState ? meta.sampleState : !intl ? 'Maharashtra' : quoteForm.toState,
      toPostalCode:
        intl && meta?.samplePostalCode ? meta.samplePostalCode : !intl ? '400050' : quoteForm.toPostalCode,
      serviceType: intl
        ? INTERNATIONAL_SERVICE_TYPES.includes(quoteForm.serviceType)
          ? quoteForm.serviceType
          : 'International Air'
        : DOMESTIC_SERVICE_TYPES.includes(quoteForm.serviceType)
          ? quoteForm.serviceType
          : 'Express',
    };
    setQuoteForm(updated);
  }

  function handleSelectFleetPreset(preset) {
    const updated = {
      ...quoteForm,
      ...preset,
    };
    setQuoteForm(updated);
    fetchQuoteForForm(updated);
    const el = document.getElementById('rates');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  }

  return (
    <main className="overflow-x-hidden">
      {/* Hero Split with Live Multi-Modal Courier Fleet Animation Above the Fold */}
      <section id="fleet" className="max-w-7xl mx-auto px-6 pt-7 pb-10 lg:pt-9 lg:pb-12 scroll-mt-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <motion.div
            initial={{ opacity: 0.9, x: -24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.45, ease: MOTION_EASE }}
            className="lg:col-span-5 flex flex-col justify-between py-1"
          >
            <div>
              <p className="text-sm font-medium text-[#C02669] dark:text-[#F472B6] tracking-tight mb-3">
                Domestic road fleet &amp; global ocean/air corridors · 220+ routes
              </p>
              <h1
                className="font-display font-bold text-[#1C1520] dark:text-[#F5F2F7] tracking-tight leading-[1.08] text-balance"
                style={{ fontSize: 'clamp(2.1rem, 3.6vw, 3.15rem)' }}
              >
                Ship parcels with certainty, track every mile.
              </h1>
              <p className="mt-4 text-base text-[#5C5162] dark:text-[#D8D6E0] leading-relaxed">
                Dispatch parcels via city vans, line-haul trucks, ocean container vessels, and cargo
                aircraft—with upfront GST quotes and live milestone scans.
              </p>

              {/* Elevated Tracking Bar */}
              <form
                onSubmit={handleTrackSubmit}
                className="mt-6 bg-white dark:bg-[#3B3E48] rounded-2xl p-2 shadow-card flex flex-col sm:flex-row items-stretch sm:items-center gap-2 transition-colors duration-200"
              >
                <div className="flex-1 flex items-center gap-2.5 px-3">
                  <Search className="w-4 h-4 text-[#8C8092] dark:text-[#B8BAC6] shrink-0" aria-hidden="true" />
                  <label htmlFor="hero-tracking-input" className="sr-only">
                    Tracking ID
                  </label>
                  <input
                    id="hero-tracking-input"
                    type="text"
                    value={trackingQuery}
                    onChange={(e) => {
                      setTrackingQuery(e.target.value);
                      if (trackingError) setTrackingError('');
                    }}
                    placeholder="Tracking ID (e.g. DTDC90482174K)"
                    className="w-full py-2.5 bg-transparent text-[#1C1520] dark:text-[#F5F2F7] placeholder:text-[#8C8092] dark:placeholder:text-[#B8BAC6] font-mono-tabular text-sm focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-sm font-semibold shadow-magenta-btn whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Track
                </button>
              </form>

              {trackingError && (
                <p role="alert" className="mt-2 text-sm text-[#B91C1C] dark:text-[#FCA5A5]">
                  {trackingError}
                </p>
              )}

              <div className="mt-3.5 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-xs text-[#5C5162] dark:text-[#D8D6E0]">
                <span className="text-[#8C8092] dark:text-[#B8BAC6]">Live samples:</span>
                {SAMPLE_TRACKING_IDS.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => navigate(`/track/${sample.id}`)}
                    className="font-mono-tabular text-[#C02669] dark:text-[#F472B6] hover:underline cursor-pointer"
                    title={sample.label}
                  >
                    {sample.id}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-3.5">
              <Link
                to="/book"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#1C1520] dark:bg-[#F5F2F7] hover:bg-[#312538] dark:hover:bg-white text-white dark:text-[#23252C] text-sm font-semibold shadow-soft-btn whitespace-nowrap"
              >
                <span>Schedule a Parcel Pickup</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <a
                href="#rates"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white dark:bg-[#3B3E48] text-[#1C1520] dark:text-[#F5F2F7] text-sm font-semibold shadow-card hover:text-[#C02669] dark:hover:text-[#F472B6] shadow-card-hover whitespace-nowrap"
              >
                <Calculator className="w-4 h-4 text-[#C02669] dark:text-[#F472B6]" aria-hidden="true" />
                <span>Calculate Cost</span>
              </a>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0.9, x: 24, scale: 0.985 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            transition={{ duration: 0.5, ease: MOTION_EASE }}
            className="lg:col-span-7"
          >
            <FleetDioramaStage
              corridorFilter={corridorFilter}
              onCorridorChange={setCorridorFilter}
              cameraTargetMode={cameraTargetMode}
              onCameraTargetChange={setCameraTargetMode}
              onSelectMode={handleSelectFleetMode}
            />
          </motion.div>
        </div>

        {/* Interactive Fleet Mode Selector & Route Simulator Bar */}
        <FleetModeSelectorDeck
          selectedModeId={selectedModeId}
          onSelectMode={handleSelectFleetMode}
          onSelectPreset={handleSelectFleetPreset}
        />

        {/* Full-width 4-column Service Metrics Strip */}
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            { metric: '14,200+', label: 'Serviceable domestic & port gateways' },
            { metric: '220+', label: 'Global air & sea trade destinations' },
            { metric: '99.4%', label: 'On-time metro hub delivery rate' },
            { metric: '100%', label: 'Timestamped scan-to-door visibility' },
          ].map((item, idx) => (
            <motion.div
              key={item.label}
              initial={{ opacity: 0.08, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={CARD_VIEWPORT}
              transition={{ duration: 0.42, delay: idx * 0.07, ease: MOTION_EASE }}
              whileHover={{ y: -3, transition: { duration: 0.2, ease: MOTION_EASE } }}
              className="bg-white dark:bg-[#3B3E48] rounded-2xl p-6 shadow-card shadow-card-hover transition-colors duration-200"
            >
              <p className="font-display text-2xl lg:text-3xl font-bold text-[#1C1520] dark:text-[#F5F2F7] tabular-nums">
                {item.metric}
              </p>
              <p className="mt-1.5 text-sm text-[#5C5162] dark:text-[#D8D6E0]">{item.label}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Services Bento Section */}
      <section id="services" className="max-w-7xl mx-auto px-6 py-14 scroll-mt-24">
        <motion.div
          initial={{ opacity: 0.08, x: -20 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={CARD_VIEWPORT}
          transition={{ duration: 0.45, ease: MOTION_EASE }}
          className="max-w-2xl mb-10"
        >
          <h2 className="font-display text-2xl lg:text-3xl font-bold text-[#1C1520] dark:text-[#F5F2F7] tracking-tight text-balance">
            Domestic express roads and international air &amp; sea lanes under one roof
          </h2>
          <p className="mt-3 text-base text-[#5C5162] dark:text-[#D8D6E0]">
            Every parcel enters the same verified chain of custody—across local vans, highway trucks,
            ocean container ships, and global air freighters.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
          <motion.div
            initial={{ opacity: 0.08, x: -28 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={CARD_VIEWPORT}
            transition={{ duration: 0.5, ease: MOTION_EASE }}
            whileHover={{ y: -3, transition: { duration: 0.2, ease: MOTION_EASE } }}
            className="lg:col-span-7 bg-white dark:bg-[#3B3E48] rounded-3xl overflow-hidden shadow-card shadow-card-hover grid grid-cols-1 md:grid-cols-2 transition-colors duration-200"
          >
            <div className="p-8 flex flex-col justify-between">
              <div>
                <p className="text-xs font-semibold text-[#C02669] dark:text-[#F472B6]">
                  01. Express &amp; Priority Air
                </p>
                <h3 className="font-display text-xl font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-2">
                  Next-day air corridors between major hubs
                </h3>
                <p className="mt-3 text-sm text-[#5C5162] dark:text-[#D8D6E0] leading-relaxed">
                  Direct air-cargo uplift for time-sensitive documents, studio prototypes, and sealed
                  electronics with priority sortation at origin and destination gateways.
                </p>
              </div>
              <div className="mt-6 pt-4">
                <Link
                  to="/book"
                  className="inline-flex items-center gap-2 text-sm font-semibold text-[#C02669] dark:text-[#F472B6] hover:text-[#A61D59] dark:hover:text-[#F9A8D4]"
                >
                  <span>Book Priority Air</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
            <div className="min-h-[240px] bg-[#F3EEF2] dark:bg-[#474B57]">
              <img
                src={PARCEL_IMG}
                alt="Pristine white express parcel sealed with a soft magenta security band"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0.08, x: 28 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={CARD_VIEWPORT}
            transition={{ duration: 0.5, delay: 0.08, ease: MOTION_EASE }}
            whileHover={{ y: -3, transition: { duration: 0.2, ease: MOTION_EASE } }}
            className="lg:col-span-5 bg-white dark:bg-[#3B3E48] rounded-3xl overflow-hidden shadow-card shadow-card-hover flex flex-col transition-colors duration-200"
          >
            <div className="h-52 bg-[#F3EEF2] dark:bg-[#474B57]">
              <img
                src={VAN_IMG}
                alt="White electric courier delivery van outside a contemporary architectural building"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-8 flex-1 flex flex-col justify-between">
              <div>
                <p className="text-xs font-semibold text-[#C02669] dark:text-[#F472B6]">
                  02. Standard Surface Fleet
                </p>
                <h3 className="font-display text-xl font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-2">
                  Reliable ground network for heavier consignments
                </h3>
                <p className="mt-2.5 text-sm text-[#5C5162] dark:text-[#D8D6E0] leading-relaxed">
                  Scheduled line-haul truck departures across local, regional, and national zones with full
                  volumetric rate transparency.
                </p>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Dedicated International Air & Ocean Freight Bento Banner with Studio Dispatch Photography */}
        <motion.div
          initial={{ opacity: 0.08, y: 28 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={CARD_VIEWPORT}
          transition={{ duration: 0.5, ease: MOTION_EASE }}
          className="mt-7 bg-white dark:bg-[#3B3E48] rounded-3xl overflow-hidden shadow-card shadow-card-hover grid grid-cols-1 lg:grid-cols-12 items-stretch transition-colors duration-200"
        >
          <div className="lg:col-span-4 min-h-[220px] bg-[#F3EEF2] dark:bg-[#474B57]">
            <img
              src={HERO_IMG}
              alt="Courier dispatch studio preparing white parcels sealed with soft magenta tape"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="lg:col-span-8 p-8 lg:p-9 grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
            <div className="lg:col-span-7">
              <p className="text-xs font-semibold text-[#C02669] dark:text-[#F472B6]">
                03. International Air &amp; Ocean Freight
              </p>
              <h3 className="font-display text-xl lg:text-2xl font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-2">
                Cross-border courier uplift via customs-cleared cargo jets &amp; sea vessels
              </h3>
              <p className="mt-2.5 text-sm text-[#5C5162] dark:text-[#D8D6E0] leading-relaxed">
                Ship express documents and commercial electronics to Singapore, Dubai, London, New York,
                Frankfurt, Sydney, and Tokyo via International Air Cargo (3-5 days) or consolidate heavy
                crates on Ocean Container Vessels (14-24 days).
              </p>
            </div>
            <div className="lg:col-span-5 grid grid-cols-1 gap-3.5">
              <motion.button
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.99 }}
                transition={{ duration: 0.18, ease: MOTION_EASE }}
                onClick={() =>
                  handleSelectFleetPreset({
                    fromCity: 'Bengaluru',
                    fromState: 'Karnataka',
                    fromPostalCode: '560038',
                    fromCountry: 'India',
                    toCity: 'Singapore',
                    toState: 'Central Region',
                    toPostalCode: '018956',
                    toCountry: 'Singapore',
                    serviceType: 'International Air',
                  })
                }
                className="text-left rounded-2xl bg-[#FDF2F7] dark:bg-[#543247] hover:bg-[#FCE7F3] dark:hover:bg-[#5F3A51] p-4 cursor-pointer transition-colors flex items-center gap-3.5"
              >
                <Plane className="w-5 h-5 text-[#C02669] dark:text-[#F472B6] shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-display font-bold text-sm text-[#1C1520] dark:text-[#F5F2F7]">
                    International Air
                  </p>
                  <p className="text-xs text-[#831843] dark:text-[#F9A8D4] mt-0.5">
                    3-5 days · Quote BLR -&gt; SIN
                  </p>
                </div>
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.99 }}
                transition={{ duration: 0.18, ease: MOTION_EASE }}
                onClick={() =>
                  handleSelectFleetPreset({
                    fromCity: 'Chennai',
                    fromState: 'Tamil Nadu',
                    fromPostalCode: '600001',
                    fromCountry: 'India',
                    toCity: 'Dubai',
                    toState: 'Dubai',
                    toPostalCode: '00000',
                    toCountry: 'United Arab Emirates',
                    serviceType: 'International Sea',
                  })
                }
                className="text-left rounded-2xl bg-[#FAF8FA] dark:bg-[#363943] hover:bg-[#F3EEF2] dark:hover:bg-[#525766] p-4 cursor-pointer transition-colors flex items-center gap-3.5"
              >
                <Ship className="w-5 h-5 text-[#1C1520] dark:text-[#F5F2F7] shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-display font-bold text-sm text-[#1C1520] dark:text-[#F5F2F7]">
                    International Sea
                  </p>
                  <p className="text-xs text-[#5C5162] dark:text-[#D8D6E0] mt-0.5">
                    14-24 days · Quote MAA -&gt; DXB
                  </p>
                </div>
              </motion.button>
            </div>
          </div>
        </motion.div>

        <div className="mt-7 grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              Icon: PackageCheck,
              title: 'Tamper-Evident Chain of Custody',
              desc: 'Every pickup scan, hub transfer, and recipient signature is stamped with operator ID and hub code.',
            },
            {
              Icon: ShieldCheck,
              title: 'Privacy-First Public Tracking',
              desc: 'Public waybill lookups mask street lines and phone numbers while preserving full milestone clarity.',
            },
            {
              Icon: Truck,
              title: 'Live Operations & Re-Attempts',
              desc: 'Field couriers record delivery confirmations or re-attempt scheduling directly from their queue.',
            },
          ].map(({ Icon, title, desc }, idx) => {
            const initialOffset =
              idx === 0 ? { x: -20, y: 14 } : idx === 1 ? { x: 0, y: 24 } : { x: 20, y: 14 };
            return (
              <motion.div
                key={title}
                initial={{ opacity: 0.08, ...initialOffset }}
                whileInView={{ opacity: 1, x: 0, y: 0 }}
                viewport={CARD_VIEWPORT}
                transition={{ duration: 0.45, delay: idx * 0.08, ease: MOTION_EASE }}
                whileHover={{ y: -3, transition: { duration: 0.2, ease: MOTION_EASE } }}
                className="bg-white dark:bg-[#3B3E48] rounded-2xl p-7 shadow-card shadow-card-hover transition-colors duration-200"
              >
                <div className="w-10 h-10 rounded-xl bg-[#FDF2F7] dark:bg-[#543247] text-[#C02669] dark:text-[#F472B6] flex items-center justify-center mb-4">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </div>
                <h3 className="font-display text-base font-bold text-[#1C1520] dark:text-[#F5F2F7]">
                  {title}
                </h3>
                <p className="mt-2 text-sm text-[#5C5162] dark:text-[#D8D6E0] leading-relaxed">
                  {desc}
                </p>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Instant Shipping Rate Estimator */}
      <section id="rates" className="max-w-7xl mx-auto px-6 py-14 scroll-mt-24">
        <div className="bg-white dark:bg-[#3B3E48] rounded-3xl p-8 lg:p-12 shadow-card transition-colors duration-200">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <motion.div
              initial={{ opacity: 0.08, x: -22 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={CARD_VIEWPORT}
              transition={{ duration: 0.48, ease: MOTION_EASE }}
              className="lg:col-span-7"
            >
              <p className="text-sm font-medium text-[#C02669] dark:text-[#F472B6]">
                Transparent Tariff Engine
              </p>
              <h2 className="font-display text-2xl lg:text-3xl font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-1.5 tracking-tight">
                Estimate your shipping charge
              </h2>
              <p className="mt-2 text-sm text-[#5C5162] dark:text-[#D8D6E0]">
                Calculated directly from active zone rate rules, volumetric weight slabs, and parcel handling cover.
              </p>

              <form onSubmit={handleEstimateSubmit} className="mt-7 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="est-from-city" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                      Origin City
                    </label>
                    <PlaceAutocompleteInput
                      id="est-from-city"
                      type="city"
                      country="India"
                      required
                      value={quoteForm.fromCity}
                      onChange={(val) => setQuoteForm((prev) => ({ ...prev, fromCity: val }))}
                      onSelect={(item) =>
                        setQuoteForm((prev) => ({
                          ...prev,
                          fromCity: item.city || item.label,
                          fromState: item.state || prev.fromState,
                          fromPostalCode: item.postalCode || prev.fromPostalCode,
                        }))
                      }
                      placeholder="e.g. Hyderabad"
                      className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/35 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="est-from-state" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                      Origin State
                    </label>
                    <input
                      id="est-from-state"
                      type="text"
                      required
                      value={quoteForm.fromState}
                      onChange={(e) => setQuoteForm({ ...quoteForm, fromState: e.target.value })}
                      className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/35 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="est-from-pin" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                      Origin Pin Code
                    </label>
                    <input
                      id="est-from-pin"
                      type="text"
                      required
                      value={quoteForm.fromPostalCode}
                      onChange={(e) => setQuoteForm({ ...quoteForm, fromPostalCode: e.target.value })}
                      className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/35 rounded-xl px-3.5 py-2.5 text-sm font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <label htmlFor="est-to-country" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                      Destination Country
                    </label>
                    <select
                      id="est-to-country"
                      value={quoteForm.toCountry}
                      onChange={(e) => handleDestinationCountryChange(e.target.value)}
                      className="w-full bg-[#FDF2F7] dark:bg-[#543247] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/35 rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#831843] dark:text-[#F9A8D4] outline-none"
                    >
                      {SUPPORTED_COUNTRIES.map((c) => (
                        <option key={c.code} value={c.name}>
                          {c.name === 'India' ? 'India (Domestic)' : `${c.name} (Intl)`}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="est-to-city" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                      Destination City
                    </label>
                    <PlaceAutocompleteInput
                      id="est-to-city"
                      type="city"
                      country={quoteForm.toCountry}
                      required
                      value={quoteForm.toCity}
                      onChange={(val) => setQuoteForm((prev) => ({ ...prev, toCity: val }))}
                      onSelect={(item) =>
                        setQuoteForm((prev) => ({
                          ...prev,
                          toCity: item.city || item.label,
                          toState: item.state || prev.toState,
                          toPostalCode: item.postalCode || prev.toPostalCode,
                        }))
                      }
                      placeholder="e.g. Bengaluru"
                      className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/35 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="est-to-state" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                      State / Region
                    </label>
                    <input
                      id="est-to-state"
                      type="text"
                      required
                      value={quoteForm.toState}
                      onChange={(e) => setQuoteForm({ ...quoteForm, toState: e.target.value })}
                      className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/35 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="est-to-pin" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                      Postal / Pin Code
                    </label>
                    <input
                      id="est-to-pin"
                      type="text"
                      required
                      value={quoteForm.toPostalCode}
                      onChange={(e) => setQuoteForm({ ...quoteForm, toPostalCode: e.target.value })}
                      className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/35 rounded-xl px-3.5 py-2.5 text-sm font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div>
                    <label htmlFor="est-weight" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                      Weight (kg)
                    </label>
                    <input
                      id="est-weight"
                      type="number"
                      step="0.1"
                      min="0.1"
                      max="500"
                      required
                      value={quoteForm.weightKg}
                      onChange={(e) => setQuoteForm({ ...quoteForm, weightKg: e.target.value })}
                      className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/35 rounded-xl px-3.5 py-2.5 text-sm font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="est-len" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                      Length (cm)
                    </label>
                    <input
                      id="est-len"
                      type="number"
                      min="1"
                      required
                      value={quoteForm.lengthCm}
                      onChange={(e) => setQuoteForm({ ...quoteForm, lengthCm: e.target.value })}
                      className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/35 rounded-xl px-3.5 py-2.5 text-sm font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="est-wid" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                      Width (cm)
                    </label>
                    <input
                      id="est-wid"
                      type="number"
                      min="1"
                      required
                      value={quoteForm.widthCm}
                      onChange={(e) => setQuoteForm({ ...quoteForm, widthCm: e.target.value })}
                      className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/35 rounded-xl px-3.5 py-2.5 text-sm font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="est-hei" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                      Height (cm)
                    </label>
                    <input
                      id="est-hei"
                      type="number"
                      min="1"
                      required
                      value={quoteForm.heightCm}
                      onChange={(e) => setQuoteForm({ ...quoteForm, heightCm: e.target.value })}
                      className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/35 rounded-xl px-3.5 py-2.5 text-sm font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="est-service" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                      Service Tier ({isCrossBorderQuote ? 'International Air & Sea' : 'Domestic'})
                    </label>
                    <select
                      id="est-service"
                      value={quoteForm.serviceType}
                      onChange={(e) => setQuoteForm({ ...quoteForm, serviceType: e.target.value })}
                      className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/35 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                    >
                      {availableQuoteServices.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="est-parcel" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                      Contents Category
                    </label>
                    <select
                      id="est-parcel"
                      value={quoteForm.parcelType}
                      onChange={(e) => setQuoteForm({ ...quoteForm, parcelType: e.target.value })}
                      className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/35 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                    >
                      {PARCEL_TYPES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {quoteError && (
                  <p role="alert" className="text-sm text-[#B91C1C] dark:text-[#FCA5A5]">
                    {quoteError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={quoteLoading}
                  className="px-6 py-3 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-sm font-semibold shadow-magenta-btn disabled:opacity-60 cursor-pointer"
                >
                  {quoteLoading ? 'Calculating Tariff...' : 'Calculate Estimated Charge'}
                </button>
              </form>
            </motion.div>

            <motion.div
              initial={{ opacity: 0.08, x: 22 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={CARD_VIEWPORT}
              transition={{ duration: 0.48, delay: 0.08, ease: MOTION_EASE }}
              className="lg:col-span-5 flex flex-col justify-between bg-[#FAF8FA] dark:bg-[#363943] rounded-2xl p-7 transition-colors duration-200"
            >
              {quoteResult ? (
                <motion.div
                  key={`${quoteResult.totalCharge}-${quoteResult.serviceType}-${quoteResult.zone}`}
                  initial={{ opacity: 0.1, y: 12, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.36, ease: MOTION_EASE }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#C02669] dark:text-[#F472B6]">
                      Live Quote Breakdown
                    </span>
                    <span className="text-xs text-[#5C5162] dark:text-[#D8D6E0]">{quoteResult.zone} Zone</span>
                  </div>
                  <p className="font-display text-4xl font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-3 tabular-nums">
                    ₹{quoteResult.totalCharge}
                  </p>
                  <p className="text-xs text-[#5C5162] dark:text-[#D8D6E0] mt-1">
                    Estimated transit: {quoteResult.estimatedWindow}
                  </p>

                  <dl className="mt-6 space-y-2.5 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-[#5C5162] dark:text-[#D8D6E0]">
                        Chargeable Weight (Vol. {quoteResult.volumetricWeightKg} kg)
                      </dt>
                      <dd className="font-mono-tabular font-medium text-[#1C1520] dark:text-[#F5F2F7]">
                        {quoteResult.billedWeightKg} kg
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-[#5C5162] dark:text-[#D8D6E0]">
                        Base Rate ({quoteResult.serviceType})
                      </dt>
                      <dd className="font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7]">
                        ₹{quoteResult.baseCharge}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-[#5C5162] dark:text-[#D8D6E0]">Weight Slab Charge</dt>
                      <dd className="font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7]">
                        ₹{quoteResult.weightCharge}
                      </dd>
                    </div>
                    {quoteResult.handlingCharge > 0 && (
                      <div className="flex justify-between">
                        <dt className="text-[#5C5162] dark:text-[#D8D6E0]">Special Handling Cover</dt>
                        <dd className="font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7]">
                          ₹{quoteResult.handlingCharge}
                        </dd>
                      </div>
                    )}
                    <div className="flex justify-between pt-2 border-t border-black/5 dark:border-white/10">
                      <dt className="text-[#5C5162] dark:text-[#D8D6E0]">GST (18%)</dt>
                      <dd className="font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7]">
                        ₹{quoteResult.gstAmount}
                      </dd>
                    </div>
                  </dl>
                </motion.div>
              ) : (
                <div>
                  <div className="w-10 h-10 rounded-xl bg-[#FDF2F7] dark:bg-[#543247] text-[#C02669] dark:text-[#F472B6] flex items-center justify-center mb-4">
                    <MapPin className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7]">
                    Ready for instant calculation
                  </h3>
                  <p className="mt-2 text-sm text-[#5C5162] dark:text-[#D8D6E0] leading-relaxed">
                    Enter your origin, destination, parcel weight, and box dimensions to preview exact
                    tariff slabs, volumetric weight comparison, and GST breakdown before booking.
                  </p>
                </div>
              )}

              <div className="mt-8">
                <Link
                  to="/book"
                  className="block w-full text-center px-5 py-3 rounded-xl bg-[#1C1520] dark:bg-[#F5F2F7] hover:bg-[#312538] dark:hover:bg-white text-white dark:text-[#23252C] text-sm font-semibold shadow-soft-btn"
                >
                  Proceed to Book Parcel
                </Link>
              </div>
            </motion.div>
          </div>
        </div>
      </section>
    </main>
  );
}
