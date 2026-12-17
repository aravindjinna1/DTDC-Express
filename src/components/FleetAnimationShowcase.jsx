import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Plane, Ship, Truck } from 'lucide-react';
import { motion } from 'motion/react';
import FleetSceneCanvas from './fleet3d/FleetSceneCanvas.jsx';

export const FLEET_MODES = [
  {
    id: 'plane',
    corridor: 'international',
    name: 'Priority Cargo Aircraft',
    badge: 'International & Domestic Air',
    eta: '1 - 5 Business Days',
    capacity: 'Customs-Cleared Priority Uplift',
    routeCode: 'BLR-AIR -> DXB-INT -> SIN',
    routeLabel: 'Bengaluru -> Singapore (International Air)',
    telemetry: '890 km/h · FL380 Airway',
    description:
      'Direct overnight domestic air uplift and customs-cleared international air cargo linking global business capitals.',
    presetQuote: {
      fromCity: 'Bengaluru',
      fromState: 'Karnataka',
      fromPostalCode: '560038',
      fromCountry: 'India',
      toCity: 'Singapore',
      toState: 'Central Region',
      toPostalCode: '018956',
      toCountry: 'Singapore',
      serviceType: 'International Air',
    },
    Icon: Plane,
  },
  {
    id: 'ship',
    corridor: 'international',
    name: 'Ocean Container Vessel',
    badge: 'International Sea',
    eta: '14 - 24 Days',
    capacity: 'Moisture-Sealed LCL & Bulk Crates',
    routeCode: 'MAA-SEA -> SIN -> DXB-PORT',
    routeLabel: 'Chennai -> Dubai (International Sea)',
    telemetry: '22 Knots · Deep-Sea Lane',
    description:
      'Cost-efficient cross-border sea freight from Chennai and Mumbai gateways to Singapore, Dubai, Europe, and US ports.',
    presetQuote: {
      fromCity: 'Chennai',
      fromState: 'Tamil Nadu',
      fromPostalCode: '600001',
      fromCountry: 'India',
      toCity: 'Dubai',
      toState: 'Dubai',
      toPostalCode: '00000',
      toCountry: 'United Arab Emirates',
      serviceType: 'International Sea',
    },
    Icon: Ship,
  },
  {
    id: 'truck',
    corridor: 'domestic',
    name: 'Heavy Line-Haul Truck',
    badge: 'National Surface',
    eta: '2 - 5 Business Days',
    capacity: 'Up to 18 Tonnes · Multi-Hub Express',
    routeCode: 'BLR-HUB -> BOM -> DEL-CARGO',
    routeLabel: 'Bengaluru -> New Delhi (Standard)',
    telemetry: '85 km/h · NH-48 Corridor',
    description:
      'GPS-tracked intercity freight haulers bridge regional hubs along national highways with tamper-evident pallet cages.',
    presetQuote: {
      fromCity: 'Bengaluru',
      fromState: 'Karnataka',
      fromPostalCode: '560038',
      fromCountry: 'India',
      toCity: 'New Delhi',
      toState: 'Delhi',
      toPostalCode: '110003',
      toCountry: 'India',
      serviceType: 'Standard',
    },
    Icon: Truck,
  },
  {
    id: 'van',
    corridor: 'domestic',
    name: 'Express Delivery Van',
    badge: 'Last-Mile & Urban',
    eta: 'Same / Next Day',
    capacity: 'Up to 350 kg · Sealed Parcel Racks',
    routeCode: 'METRO HUB -> DOORSTEP',
    routeLabel: 'Bengaluru -> Mumbai (Express)',
    telemetry: '64 km/h · City Express',
    description:
      'High-frequency metro vans collect doorstep parcels inside 45-minute pickup slots and feed directly into city sortation hubs.',
    presetQuote: {
      fromCity: 'Bengaluru',
      fromState: 'Karnataka',
      fromPostalCode: '560038',
      fromCountry: 'India',
      toCity: 'Mumbai',
      toState: 'Maharashtra',
      toPostalCode: '400050',
      toCountry: 'India',
      serviceType: 'Express',
    },
    Icon: Truck,
  },
];

export function FleetDioramaStage({
  corridorFilter,
  onCorridorChange,
  cameraTargetMode = 'overview',
  onCameraTargetChange,
  onSelectMode,
}) {
  function handleVehiclePick(modeId) {
    const mode = FLEET_MODES.find((m) => m.id === modeId);
    if (mode && onSelectMode) {
      onSelectMode(mode);
    }
  }

  const isFollowingVehicle = ['plane', 'ship', 'truck', 'van'].includes(cameraTargetMode);

  return (
    <div
      className="bg-white dark:bg-[#3B3E48] rounded-3xl p-4 sm:p-5 lg:p-6 shadow-card transition-colors duration-200"
      data-testid="fleet-3d-stage"
      data-camera-mode={cameraTargetMode}
    >
      {/* Compact Top Corridor Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3.5">
        <div
          className="inline-flex bg-[#FAF8FA] dark:bg-[#474B57] rounded-2xl p-1"
          role="tablist"
          aria-label="Transit corridor filter"
        >
          {[
            { key: 'all', label: 'All Corridors' },
            { key: 'domestic', label: 'Domestic Road' },
            { key: 'international', label: 'Sea & Air Global' },
          ].map((tab) => {
            const active = corridorFilter === tab.key && !isFollowingVehicle;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  onCorridorChange(tab.key);
                  if (onCameraTargetChange) {
                    onCameraTargetChange(tab.key === 'all' ? 'overview' : tab.key);
                  }
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#C02669] text-white shadow-soft-btn'
                    : 'text-[#5C5162] dark:text-[#D8D6E0] hover:text-[#1C1520] dark:hover:text-[#F5F2F7]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Real-Time Interactive Three.js 3D Multi-Modal Coastal Fleet Viewport */}
      <div className="relative rounded-2xl overflow-hidden bg-[#0F172A] h-[360px] sm:h-[415px] lg:h-[445px]">
        <FleetSceneCanvas
          corridorFilter={corridorFilter}
          cameraTargetMode={cameraTargetMode}
          isPlaying
          speedMultiplier={1}
          onSelectVehicle={handleVehiclePick}
        />
      </div>
    </div>
  );
}

export function FleetModeSelectorDeck({ selectedModeId, onSelectMode, onSelectPreset }) {
  const selectedMode = FLEET_MODES.find((m) => m.id === selectedModeId) || FLEET_MODES[0];

  return (
    <motion.div
      initial={{ opacity: 0.12, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
      className="mt-7 bg-white dark:bg-[#3B3E48] rounded-3xl p-6 sm:p-7 shadow-card transition-colors duration-200"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {FLEET_MODES.map((mode, idx) => {
          const Icon = mode.Icon;
          const active = selectedModeId === mode.id;
          return (
            <motion.button
              key={mode.id}
              type="button"
              initial={{ opacity: 0.08, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.1 }}
              transition={{
                duration: 0.42,
                delay: idx * 0.06,
                ease: [0.22, 1, 0.36, 1],
              }}
              whileHover={{ y: -3 }}
              whileTap={{ scale: 0.99 }}
              onClick={() => onSelectMode(mode)}
              className={`text-left rounded-2xl p-5 shadow-card-hover cursor-pointer transition-colors ${
                active
                  ? 'bg-[#FDF2F7] dark:bg-[#543247] shadow-[0_12px_30px_-8px_rgba(192,38,105,0.28)]'
                  : 'bg-[#FAF8FA] dark:bg-[#363943] hover:bg-white dark:hover:bg-[#4C505F] shadow-card'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
                    active
                      ? 'bg-[#C02669] text-white'
                      : 'bg-white dark:bg-[#3B3E48] text-[#C02669] dark:text-[#F472B6] shadow-soft-btn'
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </span>
                <span className="text-[11px] font-mono-tabular font-semibold text-[#831843] dark:text-[#F9A8D4]">
                  {mode.eta}
                </span>
              </div>
              <p className="font-display font-bold text-sm text-[#1C1520] dark:text-[#F5F2F7] mt-3">
                {mode.name}
              </p>
              <p className="text-xs text-[#5C5162] dark:text-[#D8D6E0] mt-0.5">{mode.badge}</p>
            </motion.button>
          );
        })}
      </div>

      <div className="mt-5 rounded-2xl bg-[#FAF8FA] dark:bg-[#363943] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <motion.div
          key={selectedMode.id}
          initial={{ opacity: 0.4, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="max-w-2xl"
        >
          <p className="text-xs font-semibold text-[#C02669] dark:text-[#F472B6]">
            {selectedMode.name} · {selectedMode.capacity}
          </p>
          <p className="text-sm text-[#1C1520] dark:text-[#F5F2F7] mt-1.5 leading-relaxed">
            {selectedMode.description}
          </p>
        </motion.div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onSelectPreset && onSelectPreset(selectedMode.presetQuote)}
            className="px-5 py-2.5 rounded-xl bg-white dark:bg-[#3B3E48] hover:bg-[#FDF2F7] dark:hover:bg-[#5F3A51] text-[#1C1520] dark:text-[#F5F2F7] hover:text-[#C02669] dark:hover:text-[#F472B6] text-xs font-semibold shadow-soft-btn cursor-pointer whitespace-nowrap"
          >
            Simulate {selectedMode.routeLabel}
          </button>
          <Link
            to={`/book?service=${encodeURIComponent(selectedMode.presetQuote.serviceType)}&country=${encodeURIComponent(selectedMode.presetQuote.toCountry)}`}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-xs font-semibold shadow-magenta-btn whitespace-nowrap"
          >
            <span>Book This Service</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </motion.div>
  );
}

export default function FleetAnimationShowcase({ onSelectPreset }) {
  const [corridorFilter, setCorridorFilter] = useState('all');
  const [cameraTargetMode, setCameraTargetMode] = useState('overview');
  const [selectedModeId, setSelectedModeId] = useState('plane');

  function handleSelectMode(mode) {
    setSelectedModeId(mode.id);
    setCameraTargetMode(mode.id);
    if (mode.corridor === 'domestic' && corridorFilter === 'international') {
      setCorridorFilter('all');
    } else if (mode.corridor === 'international' && corridorFilter === 'domestic') {
      setCorridorFilter('all');
    }
  }

  return (
    <section
      aria-label="Multi-modal domestic and international courier fleet showcase"
      className="max-w-7xl mx-auto px-6 py-8"
    >
      <FleetDioramaStage
        corridorFilter={corridorFilter}
        onCorridorChange={setCorridorFilter}
        cameraTargetMode={cameraTargetMode}
        onCameraTargetChange={setCameraTargetMode}
        onSelectMode={handleSelectMode}
      />
      <FleetModeSelectorDeck
        selectedModeId={selectedModeId}
        onSelectMode={handleSelectMode}
        onSelectPreset={onSelectPreset}
      />
    </section>
  );
}
