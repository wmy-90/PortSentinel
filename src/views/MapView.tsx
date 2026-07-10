import { Fragment, useState } from 'react';
import { CircleMarker, MapContainer, Marker, Polygon, Polyline, Popup, Rectangle, TileLayer, Tooltip } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import SourceTag from '../components/SourceTag';
import { chartColors } from '../domain/palette';
import { PORT_ZONES, SHIPPING_LANES, TUAS_CENTER, anchorageFillOpacity, occupancyStyle, resolveHeading } from '../domain/mapData';
import { weatherMarkerReadings } from '../domain/simulation/weatherSim';
import { TERMINAL_ZONES, WAITING_ANCHORAGE } from '../domain/vesselClassifier';
import { TERMINAL_IDS } from '../domain/types';
import { useAppState } from '../state/AppState';
import type { Disruption, DisruptionSeverity, VesselStatus } from '../domain/types';

const TILES = {
  light: {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
  },
  dark: {
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
  },
};

const SEVERITY_STYLE: Record<DisruptionSeverity, { color: string; radius: number }> = {
  red: { color: '#d03b3b', radius: 10 },
  orange: { color: '#eda100', radius: 8 },
  green: { color: '#1baf7a', radius: 6 },
  unknown: { color: '#94a3b8', radius: 5 },
};

const VESSEL_COLORS: Record<VesselStatus, string> = {
  berthed: '#1baf7a',
  manoeuvring: '#38bdf8',
  waiting: '#eda100',
  transiting: '#2a78d6',
};

const VESSEL_STATUS_LABELS: Record<VesselStatus, string> = {
  berthed: 'Berthed',
  manoeuvring: 'Manoeuvring',
  waiting: 'Waiting (anchorage)',
  transiting: 'Transiting',
};

// Icons are cached per (status, 10-degree heading bucket) so the frequent AIS
// publishes never rebuild DOM icons for markers that have not visibly turned.
const iconCache = new Map<string, L.DivIcon>();

function vesselIcon(status: VesselStatus, heading: number | null): L.DivIcon {
  const bucket = heading === null ? null : ((Math.round(heading / 10) * 10) % 360 + 360) % 360;
  const key = `${status}-${bucket ?? 'dot'}`;
  const cached = iconCache.get(key);
  if (cached) return cached;
  const color = VESSEL_COLORS[status];
  const html =
    bucket === null
      ? `<div style="width:10px;height:10px;margin:3px;border-radius:50%;background:${color};border:1px solid rgba(15,23,42,0.5)"></div>`
      : `<svg width="16" height="16" viewBox="0 0 16 16" style="transform:rotate(${bucket}deg)"><path d="M8 1.5 L12.5 14 L8 11 L3.5 14 Z" fill="${color}" stroke="rgba(15,23,42,0.5)" stroke-width="0.75"/></svg>`;
  const icon = L.divIcon({ html, className: '', iconSize: [16, 16], iconAnchor: [8, 8] });
  iconCache.set(key, icon);
  return icon;
}

// Weather sample-point icon: two stacked wave strokes (drawn SVG, same
// approach as the vessel chevrons -- no glyph or emoji icons). Cached per
// color so mode switches build at most two icons.
const weatherIconCache = new Map<string, L.DivIcon>();

function weatherIcon(color: string): L.DivIcon {
  const cached = weatherIconCache.get(color);
  if (cached) return cached;
  const html = `<svg width="18" height="18" viewBox="0 0 18 18"><path d="M2 7 Q4.5 4.5 7 7 T12 7 T17 7" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round"/><path d="M2 12 Q4.5 9.5 7 12 T12 12 T17 12" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round"/></svg>`;
  const icon = L.divIcon({ html, className: '', iconSize: [18, 18], iconAnchor: [9, 9] });
  weatherIconCache.set(color, icon);
  return icon;
}

function DisruptionMarker({ disruption }: { disruption: Disruption }) {
  const { scenario } = useAppState();
  const [loaded, setLoaded] = useState(false);
  const style = SEVERITY_STYLE[disruption.severity];

  return (
    <CircleMarker
      center={[disruption.lat, disruption.lon]}
      radius={style.radius}
      pathOptions={{ color: style.color, fillColor: style.color, fillOpacity: 0.5, weight: 1.5 }}
    >
      <Popup>
        <div className="space-y-1.5 text-sm" style={{ minWidth: 200 }}>
          <p className="font-semibold">{disruption.title}</p>
          <p className="text-xs">
            {disruption.source} -- {disruption.category} -- severity {disruption.severity}
            {disruption.startedAt ? ` -- since ${new Date(disruption.startedAt).toLocaleDateString('en-SG')}` : ''}
          </p>
          {disruption.link && (
            <a href={disruption.link} target="_blank" rel="noreferrer" className="text-xs underline">
              Event report
            </a>
          )}
          <button
            type="button"
            disabled={loaded}
            onClick={() => {
              scenario.loadDisruptionAsScenario(disruption);
              setLoaded(true);
            }}
            className="mt-1 w-full rounded border border-slate-400 px-2 py-1 text-xs font-medium disabled:opacity-50"
          >
            {loaded ? 'Loaded -- see scenario switcher on Overview' : 'Load as scenario'}
          </button>
        </div>
      </Popup>
    </CircleMarker>
  );
}

// Flagship 4 (plan 8): full-bleed Leaflet map with Tuas operational zones,
// simulated vessels and trails, terminal-zone occupancy tinting, indicative
// shipping lanes, weather sample points, and severity-colored simulated
// disruption overlays. Leaflet ignores Tailwind dark:, so tiles and stroke
// colors switch on the dark flag explicitly.
export default function MapView() {
  const { vessels, disruptions, derived, now, dark } = useAppState();
  const tiles = dark ? TILES.dark : TILES.light;
  const colors = chartColors(dark);
  const waitingCount = vessels.filter((v) => v.status === 'waiting').length;
  const weatherReadings = weatherMarkerReadings(now);

  return (
    <div className="relative -m-6" style={{ height: 'calc(100vh - 57px)' }}>
      <MapContainer center={TUAS_CENTER} zoom={11} className="h-full w-full" scrollWheelZoom>
        <TileLayer key={dark ? 'dark' : 'light'} url={tiles.url} attribution={tiles.attribution} />

        {PORT_ZONES.polygons.map((zone) => (
          <Polygon
            key={zone.id}
            positions={zone.positions}
            pathOptions={{ color: colors.primary, weight: 1.5, fillOpacity: 0.08 }}
          >
            <Tooltip sticky>{zone.name}</Tooltip>
          </Polygon>
        ))}
        {PORT_ZONES.points.map((port) => (
          <CircleMarker
            key={port.id}
            center={[port.lat, port.lon]}
            radius={4}
            pathOptions={{ color: colors.mutedText, fillColor: colors.mutedText, fillOpacity: 0.7 }}
          >
            <Tooltip>{port.name} (alternate port)</Tooltip>
          </CircleMarker>
        ))}

        {TERMINAL_IDS.map((terminal) => {
          const zone = TERMINAL_ZONES[terminal];
          const pct = derived.metrics.berthOccupancyPct[terminal];
          return (
            <Rectangle
              key={terminal}
              bounds={[
                [zone.latMin, zone.lonMin],
                [zone.latMax, zone.lonMax],
              ]}
              pathOptions={{ ...occupancyStyle(pct, colors), weight: 1 }}
            >
              <Tooltip sticky>
                {terminal} -- {pct}% berth occupancy (simulated)
              </Tooltip>
            </Rectangle>
          );
        })}

        {SHIPPING_LANES.map((lane) => (
          <Polyline
            key={lane.id}
            positions={lane.positions}
            pathOptions={{ color: colors.mutedText, weight: 1.5, dashArray: '6 6', opacity: 0.35 }}
          >
            <Tooltip sticky>{lane.name}</Tooltip>
          </Polyline>
        ))}

        {waitingCount > 0 && (
          <Rectangle
            bounds={[
              [WAITING_ANCHORAGE.latMin, WAITING_ANCHORAGE.lonMin],
              [WAITING_ANCHORAGE.latMax, WAITING_ANCHORAGE.lonMax],
            ]}
            pathOptions={{
              color: VESSEL_COLORS.waiting,
              weight: 1,
              opacity: 0.4,
              dashArray: '3 5',
              fillColor: VESSEL_COLORS.waiting,
              fillOpacity: anchorageFillOpacity(waitingCount),
            }}
          >
            <Tooltip sticky>
              Western anchorage -- {waitingCount} vessel{waitingCount === 1 ? '' : 's'} waiting (simulated)
            </Tooltip>
          </Rectangle>
        )}

        {vessels.map((vessel) => {
          const heading = resolveHeading(vessel.heading, vessel.cog);
          return (
            <Fragment key={vessel.mmsi}>
              {vessel.trail.length > 1 && (
                <Polyline
                  positions={vessel.trail}
                  pathOptions={{ color: VESSEL_COLORS[vessel.status], weight: 1.5, opacity: 0.5 }}
                />
              )}
              <Marker position={[vessel.lat, vessel.lon]} icon={vesselIcon(vessel.status, heading)}>
                <Tooltip>
                  {vessel.name} -- {vessel.status} -- {vessel.sog.toFixed(1)} kn
                  {heading !== null ? ` -- ${Math.round(heading)} deg` : ''} -- simulated
                </Tooltip>
              </Marker>
            </Fragment>
          );
        })}

        {weatherReadings.map((reading) => (
          <Marker key={reading.point.id} position={[reading.point.lat, reading.point.lon]} icon={weatherIcon(colors.primary)}>
            <Tooltip>
              {reading.point.name} -- wind {reading.wind_kmh} km/h
              {reading.wave_m !== null ? `, wave ${reading.wave_m} m` : ''}
              {reading.precipitation !== null ? `, rain ${reading.precipitation} mm` : ''} (simulated)
            </Tooltip>
          </Marker>
        ))}

        {disruptions.map((disruption) => (
          <DisruptionMarker key={disruption.id} disruption={disruption} />
        ))}
      </MapContainer>

      <div className="absolute right-3 top-3 z-[1000] w-64 rounded-lg border border-slate-200 bg-white/95 p-3 text-xs shadow-md dark:border-slate-700 dark:bg-slate-900/95">
        <p className="font-semibold">Layers</p>
        <div className="mt-1.5 space-y-1 text-slate-600 dark:text-slate-400">
          <p className="flex items-center justify-between">
            <span>Simulated vessels ({vessels.length})</span>
            <SourceTag variant="simulated" />
          </p>
          <p className="flex items-center justify-between">
            <span>Terminal occupancy (T1-T5)</span>
            <SourceTag variant="simulated" />
          </p>
          <p className="flex items-center justify-between">
            <span>Regional events ({disruptions.length})</span>
            <SourceTag variant="simulated" />
          </p>
          <p className="flex items-center justify-between">
            <span>Weather points ({weatherReadings.length})</span>
            <SourceTag variant="simulated" />
          </p>
          <p className="flex items-center justify-between">
            <span>Anchorage congestion ({waitingCount} waiting)</span>
            <SourceTag variant="simulated" />
          </p>
          <p className="flex items-center justify-between">
            <span>Port zones and lanes</span>
            <SourceTag variant="simulated" />
          </p>
          <p className="text-slate-400 dark:text-slate-500">
            All layers are deterministic simulations. Zones from curated GeoJSON; lanes indicative, not a nautical chart.
            Some regional events sit west of the default view -- zoom out to see them. Click an event for "Load as scenario".
          </p>
        </div>

        <p className="mt-2 border-t border-slate-200 pt-2 font-semibold dark:border-slate-700">Legend</p>
        <div className="mt-1 grid grid-cols-2 gap-x-2 gap-y-0.5 text-slate-600 dark:text-slate-400">
          {(Object.keys(VESSEL_COLORS) as VesselStatus[]).map((status) => (
            <p key={status} className="flex items-center gap-1.5">
              <svg width="10" height="10" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M8 1.5 L12.5 14 L8 11 L3.5 14 Z" fill={VESSEL_COLORS[status]} />
              </svg>
              {VESSEL_STATUS_LABELS[status]}
            </p>
          ))}
          {(['red', 'orange', 'green'] as DisruptionSeverity[]).map((severity) => (
            <p key={severity} className="flex items-center gap-1.5">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: SEVERITY_STYLE[severity].color, opacity: 0.7 }}
                aria-hidden="true"
              />
              Event: {severity}
            </p>
          ))}
          <p className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-3.5" style={{ backgroundColor: colors.mutedText, opacity: 0.8 }} aria-hidden="true" />
            Vessel trail
          </p>
          <p className="flex items-center gap-1.5">
            <svg width="12" height="12" viewBox="0 0 18 18" aria-hidden="true">
              <path d="M2 7 Q4.5 4.5 7 7 T12 7 T17 7" fill="none" stroke={colors.primary} strokeWidth="2" strokeLinecap="round" />
              <path d="M2 12 Q4.5 9.5 7 12 T12 12 T17 12" fill="none" stroke={colors.primary} strokeWidth="2" strokeLinecap="round" />
            </svg>
            Weather point
          </p>
          <p className="col-span-2 flex items-center gap-1.5">
            <span
              className="inline-block h-0 w-3.5 border-t border-dashed"
              style={{ borderColor: colors.mutedText }}
              aria-hidden="true"
            />
            Indicative TSS lane
          </p>
          <p className="col-span-2 flex items-center gap-1.5">
            {[
              { label: '<70%', style: occupancyStyle(60, colors) },
              { label: '70-84%', style: occupancyStyle(75, colors) },
              { label: '>=85%', style: occupancyStyle(90, colors) },
            ].map(({ label, style }) => (
              <span key={label} className="flex items-center gap-1">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: style.fillColor, opacity: 0.6 }}
                  aria-hidden="true"
                />
                {label}
              </span>
            ))}
            <span className="text-slate-400 dark:text-slate-500">occupancy</span>
          </p>
        </div>
      </div>
    </div>
  );
}
