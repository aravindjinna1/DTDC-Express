import { useMemo, useState } from 'react';
import { Leaf, MapPin, Plane, Ship, Truck } from 'lucide-react';
import {
  buildRouteWaypoints,
  getShipmentProgressRatio,
} from '@shared/logisticsIntelligence.js';

// Simple equirectangular projection into a crisp 760x340 SVG viewport
function projectPoint(lat, lon, isInternational) {
  if (isInternational) {
    // World bounding box centered nicely across Europe/Africa/India/Asia/Americas/Australia
    const x = ((lon + 115) / 290) * 700 + 30;
    const y = ((65 - lat) / 115) * 280 + 30;
    return {
      x: Math.max(36, Math.min(724, x)),
      y: Math.max(36, Math.min(304, y)),
    };
  }
  // India corridor bounding box
  const x = ((lon - 66) / 30) * 560 + 100;
  const y = ((34 - lat) / 27) * 260 + 40;
  return {
    x: Math.max(60, Math.min(700, x)),
    y: Math.max(36, Math.min(304, y)),
  };
}

function samplePolylinePoint(points, ratio) {
  if (!points.length) return { x: 0, y: 0, angle: 0 };
  if (points.length === 1 || ratio <= 0) return { ...points[0], angle: 0 };
  if (ratio >= 1) return { ...points[points.length - 1], angle: 0 };

  const segLengths = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i - 1].x;
    const dy = points[i].y - points[i - 1].y;
    const len = Math.hypot(dx, dy);
    segLengths.push(len);
    total += len;
  }
  let target = total * ratio;
  for (let i = 0; i < segLengths.length; i++) {
    if (target <= segLengths[i] || i === segLengths.length - 1) {
      const t = segLengths[i] > 0 ? target / segLengths[i] : 0;
      const p0 = points[i];
      const p1 = points[i + 1];
      return {
        x: p0.x + (p1.x - p0.x) * t,
        y: p0.y + (p1.y - p0.y) * t,
        angle: (Math.atan2(p1.y - p0.y, p1.x - p0.x) * 180) / Math.PI,
      };
    }
    target -= segLengths[i];
  }
  return { ...points[points.length - 1], angle: 0 };
}

function buildCurvedPath(pts, arcLift = 24) {
  if (pts.length < 2) return '';
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const p0 = pts[i - 1];
    const p1 = pts[i];
    const mx = (p0.x + p1.x) / 2;
    const my = (p0.y + p1.y) / 2 - arcLift;
    d += ` Q ${mx.toFixed(1)} ${my.toFixed(1)} ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

export default function LiveRouteMap({
  origin,
  destination,
  serviceType = 'Express',
  currentStatus = 'Booked',
  carbonKg = 0,
  routeData = null,
}) {
  const [selectedHub, setSelectedHub] = useState(null);

  const { route, projected, fullPath, progressRatio, activePos } = useMemo(() => {
    const computed =
      routeData || buildRouteWaypoints(origin || {}, destination || {}, serviceType);
    const pts = computed.waypoints.map((wp) => ({
      ...wp,
      ...projectPoint(wp.lat, wp.lon, computed.isInternational),
    }));
    const lift = computed.mode === 'air' ? 38 : computed.mode === 'sea' ? -18 : 16;
    const ratio = getShipmentProgressRatio(currentStatus);

    // Dense samples for smooth progress dot position along quadratic curves
    const sampled = [];
    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1];
      const p1 = pts[i];
      const mx = (p0.x + p1.x) / 2;
      const my = (p0.y + p1.y) / 2 - lift;
      for (let s = 0; s <= 12; s++) {
        const t = s / 12;
        const inv = 1 - t;
        sampled.push({
          x: inv * inv * p0.x + 2 * inv * t * mx + t * t * p1.x,
          y: inv * inv * p0.y + 2 * inv * t * my + t * t * p1.y,
        });
      }
    }
    return {
      route: computed,
      projected: pts,
      fullPath: buildCurvedPath(pts, lift),
      progressRatio: ratio,
      activePos: samplePolylinePoint(sampled.length ? sampled : pts, ratio),
    };
  }, [origin, destination, serviceType, currentStatus, routeData]);

  const ModeIcon = route.mode === 'air' ? Plane : route.mode === 'sea' ? Ship : Truck;
  const activeColor = route.mode === 'air' ? '#3B82F6' : route.mode === 'sea' ? '#0EA5E9' : '#C02669';

  return (
    <section
      className="bg-white dark:bg-[#3B3E48] rounded-3xl p-6 shadow-card"
      data-testid="live-route-map"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#FDF2F7] dark:bg-[#543247] text-[#C02669] dark:text-[#F472B6] flex items-center justify-center">
            <ModeIcon className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-[#1C1520] dark:text-[#F5F2F7]">
              Live {route.isInternational ? 'Global' : 'Domestic'} Route Map
            </h3>
            <p className="text-xs text-[#5C5162] dark:text-[#D8D6E0]">
              {origin?.city || 'Origin'} → {destination?.city || 'Destination'} ·{' '}
              <span className="font-mono-tabular font-semibold">{route.totalDistanceKm.toLocaleString()} km</span>{' '}
              · {Math.round(progressRatio * 100)}% complete
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0]">
          <span className="px-2.5 py-1 rounded-lg bg-[#FAF8FA] dark:bg-[#474B57] capitalize">
            {route.mode} corridor
          </span>
          {carbonKg > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F0FDF4] dark:bg-[#2B4C3C] text-[#15803D] dark:text-[#4ADE80]">
              <Leaf className="w-3.5 h-3.5" aria-hidden="true" />
              {carbonKg} kg CO₂
            </span>
          )}
        </div>
      </div>

      <div className="relative rounded-2xl overflow-hidden bg-[#F5F2F7] dark:bg-[#2E3038]">
        <svg
          viewBox="0 0 760 340"
          className="w-full h-56 sm:h-64 block"
          role="img"
          aria-label={`Animated route map from ${origin?.city || 'origin'} to ${destination?.city || 'destination'}`}
        >
          <defs>
            <pattern id="map-grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke="currentColor"
                strokeWidth="0.6"
                className="text-black/[0.06] dark:text-white/[0.08]"
              />
            </pattern>
            <linearGradient id="route-grad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#C02669" />
              <stop offset="100%" stopColor={activeColor} />
            </linearGradient>
          </defs>

          <rect width="760" height="340" fill="url(#map-grid)" />

          {/* Stylized minimalist land silhouette for instant spatial orientation */}
          {route.isInternational ? (
            <g className="fill-black/[0.06] dark:fill-white/[0.09]">
              <path d="M55 82 Q130 58 190 95 L182 152 Q145 170 115 152 L72 128 Z" />
              <path d="M168 182 Q212 182 225 232 L198 292 Q170 282 162 232 Z" />
              <path d="M286 72 Q358 58 415 88 L405 135 Q352 145 300 128 Z" />
              <path d="M308 138 Q372 135 395 192 L368 258 Q332 252 315 202 Z" />
              <path d="M405 88 Q525 58 638 98 L612 168 Q548 192 492 178 L452 156 L418 142 Z" />
              <path d="M495 156 L532 158 L520 202 L500 198 Z" />
              <path d="M598 228 Q662 222 688 265 L652 292 Q608 286 594 252 Z" />
            </g>
          ) : (
            <g className="fill-black/[0.065] dark:fill-white/[0.09]">
              <path d="M300 42 L355 38 L398 78 L465 95 L535 122 L548 148 L475 168 L442 212 L392 268 L358 308 L325 275 L292 215 L235 172 L245 132 L292 98 Z" />
            </g>
          )}

          {/* Planned route guide */}
          <path
            d={fullPath}
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeDasharray="6 6"
            className="text-black/20 dark:text-white/25"
          />

          {/* Active route highlight */}
          <path
            d={fullPath}
            fill="none"
            stroke="url(#route-grad)"
            strokeWidth="3.5"
            strokeLinecap="round"
            pathLength="100"
            strokeDasharray={`${Math.max(4, Math.round(progressRatio * 100))} 100`}
          />

          {/* Hub pins */}
          {projected.map((wp, idx) => {
            const isSelected = selectedHub?.name === wp.name;
            return (
              <g
                key={`${wp.name}-${idx}`}
                className="cursor-pointer"
                onClick={() => setSelectedHub(wp)}
              >
                <circle
                  cx={wp.x}
                  cy={wp.y}
                  r={isSelected ? 12 : wp.role === 'hub' ? 7 : 9}
                  fill={wp.role === 'origin' ? '#C02669' : wp.role === 'destination' ? '#15803D' : activeColor}
                  opacity="0.22"
                />
                <circle
                  cx={wp.x}
                  cy={wp.y}
                  r={wp.role === 'hub' ? 4.5 : 5.5}
                  fill={wp.role === 'origin' ? '#C02669' : wp.role === 'destination' ? '#15803D' : activeColor}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
                <text
                  x={wp.x}
                  y={wp.y + (wp.y > 265 ? -13 : 19)}
                  textAnchor="middle"
                  className="fill-[#1C1520] dark:fill-[#F5F2F7] text-[11px] font-semibold"
                >
                  {wp.name}
                </text>
              </g>
            );
          })}

          {/* Animated current parcel beacon */}
          {currentStatus !== 'Cancelled' && (
            <g transform={`translate(${activePos.x.toFixed(1)}, ${activePos.y.toFixed(1)})`}>
              <circle r="13" fill={activeColor} opacity="0.25">
                <animate attributeName="r" values="9;16;9" dur="2.2s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="0.35;0.08;0.35" dur="2.2s" repeatCount="indefinite" />
              </circle>
              <circle r="6.5" fill={activeColor} stroke="#FFFFFF" strokeWidth="2.2" />
            </g>
          )}
        </svg>

        {selectedHub && (
          <div className="absolute top-3 right-3 bg-white dark:bg-[#3B3E48] rounded-xl px-3.5 py-2.5 shadow-card text-xs max-w-[200px]">
            <div className="flex items-center gap-1.5 font-semibold text-[#1C1520] dark:text-[#F5F2F7]">
              <MapPin className="w-3.5 h-3.5 text-[#C02669] dark:text-[#F472B6]" aria-hidden="true" />
              <span>{selectedHub.name}</span>
            </div>
            <p className="text-[#5C5162] dark:text-[#D8D6E0] font-mono-tabular mt-0.5">
              {selectedHub.hubCode} · {selectedHub.role}
            </p>
            <button
              type="button"
              onClick={() => setSelectedHub(null)}
              className="mt-1 text-[11px] font-semibold text-[#C02669] dark:text-[#F472B6] cursor-pointer"
            >
              Close
            </button>
          </div>
        )}
      </div>

      {/* Waypoint leg summary */}
      <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs text-[#5C5162] dark:text-[#D8D6E0]">
        {route.waypoints.map((wp, idx) => (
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
