import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Leaf, Loader2, LocateFixed, MapPin, Plane, Ship, Truck } from 'lucide-react';
import { api } from '../api/client.js';
import { useTheme } from '../context/ThemeContext.jsx';
import {
  buildGeodesicArc,
  buildRouteWaypoints,
  getShipmentProgressRatio,
  samplePolylineLatLng,
} from '@shared/logisticsIntelligence.js';

function createPinIcon(color, size = 14, ringColor = 'rgba(192,38,105,0.22)') {
  return L.divIcon({
    className: 'dtdc-map-pin-icon',
    iconSize: [size + 16, size + 16],
    iconAnchor: [(size + 16) / 2, (size + 16) / 2],
    html: `<span style="position:relative;display:flex;align-items:center;justify-content:center;width:${size + 16}px;height:${size + 16}px;">
      <span style="position:absolute;inset:0;border-radius:9999px;background:${ringColor};"></span>
      <span style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:2.5px solid #FFFFFF;box-shadow:0 2px 6px rgba(0,0,0,0.25);"></span>
    </span>`,
  });
}

function createBeaconIcon(color) {
  return L.divIcon({
    className: 'dtdc-map-beacon-icon',
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    html: `<span style="position:relative;display:flex;align-items:center;justify-content:center;width:30px;height:30px;">
      <span class="dtdc-beacon-pulse" style="position:absolute;inset:0;border-radius:9999px;background:${color};opacity:0.32;"></span>
      <span style="width:14px;height:14px;border-radius:9999px;background:${color};border:2.5px solid #FFFFFF;box-shadow:0 2px 8px rgba(0,0,0,0.35);"></span>
    </span>`,
  });
}

function formatDuration(minutes) {
  if (!minutes || minutes <= 0) return '';
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export default function LiveRouteMap({
  origin,
  destination,
  serviceType = 'Express',
  currentStatus = 'Booked',
  carbonKg = 0,
  routeData = null,
}) {
  const { isDark } = useTheme();
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const tileLayerRef = useRef(null);
  const overlayLayerRef = useRef(null);

  const [geoConfigured, setGeoConfigured] = useState(null);
  const [liveRoute, setLiveRoute] = useState(null);
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [selectedHub, setSelectedHub] = useState(null);

  const fallbackRoute = useMemo(() => {
    const base = routeData || buildRouteWaypoints(origin || {}, destination || {}, serviceType);
    let path = [];
    for (let i = 1; i < base.waypoints.length; i++) {
      const seg = buildGeodesicArc(base.waypoints[i - 1], base.waypoints[i], 36);
      if (i > 1 && seg.length > 0) seg.shift();
      path = path.concat(seg);
    }
    return {
      ...base,
      routeType: 'arc',
      source: 'catalog-arc',
      configured: false,
      durationMinutes: null,
      path,
    };
  }, [origin, destination, serviceType, routeData]);

  const activeRoute = liveRoute || fallbackRoute;
  const progressRatio = getShipmentProgressRatio(currentStatus);

  const originCity = origin?.city || '';
  const originState = origin?.state || '';
  const originCountry = origin?.country || 'India';
  const originLat = origin?.coordinates?.lat ?? '';
  const originLon = origin?.coordinates?.lon ?? '';

  const destCity = destination?.city || '';
  const destState = destination?.state || '';
  const destCountry = destination?.country || 'India';
  const destLat = destination?.coordinates?.lat ?? '';
  const destLon = destination?.coordinates?.lon ?? '';

  // Check whether server has GEOAPIFY_API_KEY configured
  useEffect(() => {
    let active = true;
    api
      .get('/geo/status')
      .then((res) => {
        if (active) setGeoConfigured(Boolean(res.data?.configured));
      })
      .catch(() => {
        if (active) setGeoConfigured(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Resolve real geocoded coordinates + domestic road route / international arc
  useEffect(() => {
    if (!originCity && !destCity) return undefined;
    let active = true;
    setLoadingRoute(true);
    setSelectedHub(null);

    api
      .post('/geo/route', {
        origin: {
          city: originCity,
          state: originState,
          country: originCountry,
          coordinates:
            originLat !== '' && originLon !== ''
              ? { lat: Number(originLat), lon: Number(originLon) }
              : undefined,
        },
        destination: {
          city: destCity,
          state: destState,
          country: destCountry,
          coordinates:
            destLat !== '' && destLon !== ''
              ? { lat: Number(destLat), lon: Number(destLon) }
              : undefined,
        },
        serviceType,
      })
      .then((res) => {
        if (active && res.data?.route) {
          setLiveRoute(res.data.route);
          if (typeof res.data.route.configured === 'boolean') {
            setGeoConfigured(res.data.route.configured);
          }
        }
      })
      .catch(() => {
        if (active) setLiveRoute(null);
      })
      .finally(() => {
        if (active) setLoadingRoute(false);
      });

    return () => {
      active = false;
    };
  }, [
    originCity,
    originState,
    originCountry,
    originLat,
    originLon,
    destCity,
    destState,
    destCountry,
    destLat,
    destLon,
    serviceType,
  ]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return undefined;

    const map = L.map(mapContainerRef.current, {
      zoomControl: false,
      attributionControl: false,
      scrollWheelZoom: false,
      worldCopyJump: true,
    });

    L.control.zoom({ position: 'topleft' }).addTo(map);
    L.control
      .attribution({ position: 'bottomright', prefix: false })
      .addAttribution('Powered by <a href="https://www.geoapify.com/" target="_blank" rel="noreferrer">Geoapify</a> · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>')
      .addTo(map);

    overlayLayerRef.current = L.layerGroup().addTo(map);
    map.setView([15.2, 78.0], 5);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      overlayLayerRef.current = null;
    };
  }, []);

  // Swap Geoapify tile style automatically when light/dark theme toggles
  useEffect(() => {
    const map = mapRef.current;
    if (!map || geoConfigured === null) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }

    if (geoConfigured) {
      const style = isDark ? 'dark-matter' : 'osm-bright';
      const tileUrl = `/api/geo/tiles/${style}/{z}/{x}/{y}.png`;
      tileLayerRef.current = L.tileLayer(tileUrl, {
        maxZoom: 18,
        minZoom: 2,
        detectRetina: false,
        crossOrigin: true,
      }).addTo(map);
    }
  }, [isDark, geoConfigured]);

  const fitMapToRoute = useCallback(() => {
    const map = mapRef.current;
    if (!map || !activeRoute?.path?.length) return;
    const bounds = L.latLngBounds(activeRoute.path);
    if (activeRoute.waypoints?.length) {
      activeRoute.waypoints.forEach((wp) => bounds.extend([wp.lat, wp.lon]));
    }
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [46, 46], maxZoom: activeRoute.isInternational ? 5 : 10 });
    }
  }, [activeRoute]);

  const ModeIcon = activeRoute.mode === 'air' ? Plane : activeRoute.mode === 'sea' ? Ship : Truck;
  const activeColor =
    activeRoute.mode === 'air' ? '#3B82F6' : activeRoute.mode === 'sea' ? '#0EA5E9' : '#C02669';

  // Render route polyline, pins, and active parcel marker on Leaflet
  useEffect(() => {
    const map = mapRef.current;
    const layer = overlayLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const path = Array.isArray(activeRoute.path) ? activeRoute.path : [];
    const waypoints = Array.isArray(activeRoute.waypoints) ? activeRoute.waypoints : [];

    if (path.length >= 2) {
      // Planned guide path
      L.polyline(path, {
        color: isDark ? '#B8BAC6' : '#5C5162',
        opacity: isDark ? 0.35 : 0.28,
        weight: 3.5,
        dashArray: activeRoute.routeType === 'road' ? '6 8' : '8 8',
        lineCap: 'round',
      }).addTo(layer);

      // Active completed segment highlight
      const beacon = samplePolylineLatLng(path, progressRatio);
      if (beacon && currentStatus !== 'Cancelled') {
        const completedPath = [...path.slice(0, beacon.index + 1), [beacon.lat, beacon.lon]];
        if (completedPath.length >= 2) {
          L.polyline(completedPath, {
            color: activeColor,
            opacity: 0.95,
            weight: 4,
            lineCap: 'round',
          }).addTo(layer);
        }
      }
    }

    waypoints.forEach((wp) => {
      const color =
        wp.role === 'origin' ? '#C02669' : wp.role === 'destination' ? '#15803D' : activeColor;
      const ring =
        wp.role === 'origin'
          ? 'rgba(192,38,105,0.22)'
          : wp.role === 'destination'
            ? 'rgba(21,128,61,0.22)'
            : 'rgba(59,130,246,0.22)';

      const marker = L.marker([wp.lat, wp.lon], {
        icon: createPinIcon(color, wp.role === 'hub' ? 10 : 13, ring),
        title: wp.name,
      });

      marker.on('click', () => {
        setSelectedHub(wp);
      });

      marker.bindTooltip(wp.name, {
        direction: wp.role === 'origin' ? 'top' : 'bottom',
        offset: [0, wp.role === 'origin' ? -10 : 10],
        permanent: wp.role !== 'hub',
        className: 'dtdc-map-label',
      });

      marker.addTo(layer);
    });

    if (currentStatus !== 'Cancelled' && currentStatus !== 'Delivered' && path.length >= 2) {
      const beacon = samplePolylineLatLng(path, progressRatio);
      if (beacon) {
        L.marker([beacon.lat, beacon.lon], {
          icon: createBeaconIcon(activeColor),
          interactive: false,
          zIndexOffset: 500,
        }).addTo(layer);
      }
    }

    fitMapToRoute();
  }, [activeRoute, activeColor, currentStatus, progressRatio, isDark, fitMapToRoute]);

  const routeSourceLabel =
    activeRoute.source === 'geoapify-routing'
      ? 'Road route'
      : activeRoute.isInternational
        ? `${activeRoute.mode === 'sea' ? 'Sea' : 'Air'} corridor`
        : 'Estimated corridor';

  return (
    <section
      className="bg-white dark:bg-[#3B3E48] rounded-3xl p-6 shadow-card"
      data-testid="live-route-map"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#FDF2F7] dark:bg-[#543247] text-[#C02669] dark:text-[#F472B6] flex items-center justify-center shrink-0">
            <ModeIcon className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-[#1C1520] dark:text-[#F5F2F7]">
              Live {activeRoute.isInternational ? 'Global' : 'Domestic'} Route Map
            </h3>
            <p className="text-xs text-[#5C5162] dark:text-[#D8D6E0]">
              {origin?.city || 'Origin'} → {destination?.city || 'Destination'} ·{' '}
              <span className="font-mono-tabular font-semibold">
                {activeRoute.totalDistanceKm.toLocaleString()} km
              </span>
              {activeRoute.durationMinutes
                ? ` · ~${formatDuration(activeRoute.durationMinutes)} drive`
                : ''}
              {' · '}
              <span className="tabular-nums">{Math.round(progressRatio * 100)}% complete</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs text-[#5C5162] dark:text-[#D8D6E0]">
          <span>{routeSourceLabel}</span>
          {carbonKg > 0 && (
            <span className="inline-flex items-center gap-1 text-[#15803D] dark:text-[#4ADE80] font-medium tabular-nums">
              <Leaf className="w-3.5 h-3.5" aria-hidden="true" />
              {carbonKg} kg CO₂
            </span>
          )}
        </div>
      </div>

      <div className="relative rounded-2xl overflow-hidden bg-[#F1EDF2] dark:bg-[#2A2D36] border border-[#E7E0E6] dark:border-white/10">
        <div
          ref={mapContainerRef}
          className={`w-full h-72 sm:h-80 z-0 ${geoConfigured === false ? 'dtdc-map-fallback-grid' : ''}`}
          role="region"
          aria-label={`Interactive route map from ${origin?.city || 'origin'} to ${destination?.city || 'destination'}`}
        />

        {loadingRoute && (
          <div className="absolute top-3 right-3 z-[450] inline-flex items-center gap-1.5 rounded-xl bg-white/95 dark:bg-[#343741]/95 px-3 py-1.5 text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] shadow-card">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C02669]" aria-hidden="true" />
            <span>Locating route...</span>
          </div>
        )}

        <button
          type="button"
          onClick={fitMapToRoute}
          aria-label="Fit map to route"
          title="Fit route"
          className="absolute bottom-3 left-3 z-[450] w-9 h-9 rounded-xl bg-white/95 dark:bg-[#343741]/95 text-[#1C1520] dark:text-[#F5F2F7] hover:text-[#C02669] dark:hover:text-[#F472B6] shadow-card flex items-center justify-center cursor-pointer transition-colors"
        >
          <LocateFixed className="w-4 h-4" aria-hidden="true" />
        </button>

        {geoConfigured === false && (
          <div className="absolute top-3 left-14 z-[450] rounded-xl bg-white/95 dark:bg-[#343741]/95 px-3 py-1.5 text-[11px] text-[#5C5162] dark:text-[#D8D6E0] shadow-card max-w-[260px]">
            Geoapify tiles inactive. Add <span className="font-mono-tabular font-semibold">GEOAPIFY_API_KEY</span> on the server to enable street tiles.
          </div>
        )}

        {selectedHub && (
          <div className="absolute top-3 right-3 z-[460] bg-white dark:bg-[#3B3E48] rounded-xl px-3.5 py-2.5 shadow-card text-xs max-w-[210px] border border-[#EFE9EE] dark:border-white/10">
            <div className="flex items-center gap-1.5 font-semibold text-[#1C1520] dark:text-[#F5F2F7]">
              <MapPin className="w-3.5 h-3.5 text-[#C02669] dark:text-[#F472B6]" aria-hidden="true" />
              <span>{selectedHub.name}</span>
            </div>
            <p className="text-[#5C5162] dark:text-[#D8D6E0] font-mono-tabular mt-0.5 capitalize">
              {selectedHub.hubCode} · {selectedHub.role}
            </p>
            <p className="text-[#8C8092] dark:text-[#B8BAC6] font-mono-tabular text-[11px] mt-0.5">
              {Number(selectedHub.lat).toFixed(4)}, {Number(selectedHub.lon).toFixed(4)}
            </p>
            <button
              type="button"
              onClick={() => setSelectedHub(null)}
              className="mt-1.5 text-[11px] font-semibold text-[#C02669] dark:text-[#F472B6] cursor-pointer"
            >
              Close
            </button>
          </div>
        )}
      </div>

      {/* Waypoint leg summary */}
      <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs text-[#5C5162] dark:text-[#D8D6E0]">
        {activeRoute.waypoints.map((wp, idx) => (
          <span key={`${wp.hubCode}-${idx}`} className="inline-flex items-center gap-1.5">
            {idx > 0 && <span className="text-[#8C8092] dark:text-[#B8BAC6]">→</span>}
            <span className="font-medium text-[#1C1520] dark:text-[#F5F2F7]">{wp.name}</span>
            <span className="font-mono-tabular text-[11px] text-[#8C8092] dark:text-[#B8BAC6]">
              ({wp.hubCode})
            </span>
          </span>
        ))}
      </div>
    </section>
  );
}
