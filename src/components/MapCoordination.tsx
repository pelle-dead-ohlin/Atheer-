import { useEffect, useState, useRef } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { closestTo, isFresh, Point } from '../lib/care';
import { APIProvider, Map, AdvancedMarker } from '@vis.gl/react-google-maps';
import { UserProfile, UserLocation } from '../types';
import { MapPin, User, AlertCircle, Radio, ZoomIn, ZoomOut, Compass, RefreshCw, Key, ShieldAlert, CheckCircle2, HelpCircle } from 'lucide-react';

const SYSTEM_API_KEY = process.env.GOOGLE_MAPS_PLATFORM_KEY || '';

const isValidKeyFormat = (key: string) => {
  if (!key) return false;
  const clean = key.trim();
  return clean.startsWith('AIza') && clean.length > 20;
};

export interface ElderlyLocation extends Point {
  updatedAt: string;
}

interface MapCoordinationProps {
  elderlyLocation?: ElderlyLocation;
  elderlyName?: string;
  familyMembers: UserProfile[]; // everyone except the elderly person
  liveLocations?: UserLocation[];
  now: Date;
}

export default function MapCoordination({ elderlyLocation, elderlyName = 'Elderly relative', familyMembers, liveLocations = [], now }: MapCoordinationProps) {
  // Catch Google Maps authentications failures (e.g. InvalidKeyMapError) on-the-fly
  const [mapAuthError, setMapAuthError] = useState(false);

  // Support custom UI level override for debugging keys on the fly
  const [localKeyOverride, setLocalKeyOverride] = useState(() => {
    return localStorage.getItem('atheer_maps_key_override') || '';
  });

  const activeKey = (localKeyOverride.trim() || SYSTEM_API_KEY.trim());
  const hasValidFormat = isValidKeyFormat(activeKey);

  const [useSimulated, setUseSimulated] = useState(!hasValidFormat);
  const [showDiagnosticHelp, setShowDiagnosticHelp] = useState(true);

  // Install global hook to catch Maps auth errors automatically
  useEffect(() => {
    const originalGmAuthFailure = (window as any).gm_authFailure;

    (window as any).gm_authFailure = () => {
      console.warn("Google Maps Authentication Failure detected (InvalidKeyMapError). Safely falling back to the local Radar Grid.");
      setMapAuthError(true);
      setUseSimulated(true); // Automatically switch to simulated grid
      if (originalGmAuthFailure) {
        try {
          originalGmAuthFailure();
        } catch (e) {}
      }
    };

    return () => {
      (window as any).gm_authFailure = originalGmAuthFailure;
    };
  }, []);

  // Sync state if active key properties change
  useEffect(() => {
    if (!hasValidFormat) {
      setUseSimulated(true);
    } else if (!mapAuthError) {
      // If we manually put a valid format key and have no current error, allow attempting G-Maps
      setUseSimulated(false);
    }
  }, [activeKey, hasValidFormat, mapAuthError]);

  const handleSaveOverrideKey = (newKey: string) => {
    const cleanKey = newKey.trim();
    setMapAuthError(false); // Reset error state to retry with new key
    setLocalKeyOverride(cleanKey);
    localStorage.setItem('atheer_maps_key_override', cleanKey);
    if (isValidKeyFormat(cleanKey)) {
      setUseSimulated(false);
    }
  };

  const handleClearOverride = () => {
    setMapAuthError(false); // Reset error state
    setLocalKeyOverride('');
    localStorage.removeItem('atheer_maps_key_override');
    if (!isValidKeyFormat(SYSTEM_API_KEY)) {
      setUseSimulated(true);
    }
  };

  // Combine static member locations with live locations
  const displayLocations = familyMembers.reduce((acc: any[], member) => {
    const live = liveLocations.find(l => l.userId === member.uid);
    if (live) {
      acc.push({ ...live, isLive: isFresh(live.updatedAt, now) });
    } else if (member.lastLocation) {
      acc.push({
        userId: member.uid,
        displayName: member.displayName,
        lat: member.lastLocation.lat,
        lng: member.lastLocation.lng,
        isLive: false
      });
    }
    return acc;
  }, []);

  // Centre on the elderly person, or on the family until that location is known
  const center: Point | undefined = elderlyLocation || displayLocations[0];
  const targetLat = center?.lat ?? 25.2048;
  const targetLng = center?.lng ?? 55.2708;
  const elderlyIsLive = !!elderlyLocation && isFresh(elderlyLocation.updatedAt, now);
  const elderlyLabel = elderlyLocation && !elderlyIsLive
    ? `${elderlyName}, seen ${formatDistanceToNow(new Date(elderlyLocation.updatedAt), { addSuffix: true })}`
    : elderlyName;

  // Zoom level state (default 1 means 10km grid matches ~160px)
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
  };

  const handleMouseUpOrLeave = () => {
    setIsDragging(false);
  };

  const zoomIn = () => setZoom(prev => Math.min(prev * 1.5, 8));
  const zoomOut = () => setZoom(prev => Math.max(prev / 1.5, 0.25));
  const resetMap = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  // Convert lat/lng to local viewport center-offset coordinate
  // 1 degree latitude ~ 111 km; longitude degrees shrink away from the equator
  const latToKm = 111;
  const lngToKm = 111 * Math.cos(targetLat * Math.PI / 180);

  // Base scale: 1km is represented by 40 pixels at zoom level 1
  const baseScale = 40;
  const scale = baseScale * zoom;

  const getCanvasCoords = (lat: number, lng: number) => {
    const dLat = lat - targetLat;
    const dLng = lng - targetLng;

    const dy = -dLat * latToKm * scale; // negative because lat increases upwards
    const dx = dLng * lngToKm * scale;

    return {
      x: dx + pan.x,
      y: dy + pan.y
    };
  };

  return (
    <div className="h-full min-h-[460px] flex flex-col rounded-3xl overflow-hidden shadow-inner border border-editorial-accent/15 bg-white relative">
      {/* Top Header Mode Controller */}
      <div className="flex items-center justify-between px-6 py-4 bg-white/95 border-b border-editorial-accent/10 backdrop-blur-sm z-20">
        <div>
          <h3 className="font-serif italic text-base flex items-center gap-2">
            <Compass className="w-5 h-5 text-editorial-accent animate-spin-slow" />
            Response & Coordination Hub
          </h3>
          <p className="text-[10px] text-gray-400 font-mono">
            {useSimulated ? "DISTANCE RADAR" : "GOOGLE MAPS"}
          </p>
        </div>

        {/* Floating Toggle Controls */}
        <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-full text-xs">
          <button
            onClick={() => setUseSimulated(true)}
            className={`px-4 py-1.5 rounded-full font-medium transition ${
              useSimulated
                ? 'bg-editorial-accent text-white shadow-sm'
                : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            🛰️ Radar Grid
          </button>
          <button
            onClick={() => setUseSimulated(false)}
            className={`px-4 py-1.5 rounded-full font-medium transition ${
              !useSimulated
                ? 'bg-editorial-accent text-white shadow-sm'
                : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            🌍 G-Maps
          </button>
        </div>
      </div>

      {/* Main Map Body */}
      <div className="flex-1 relative overflow-hidden" ref={containerRef}>
        {!elderlyLocation && (
          <p className="absolute top-4 left-4 right-4 z-20 max-w-md mx-auto bg-white border border-editorial-accent/20 rounded-2xl p-4 text-sm text-center shadow-md">
            {elderlyName} isn't sharing a location. They can turn on "Share my location" on their own screen.
          </p>
        )}
        {useSimulated ? (
          /* ====================================================================== */
          /* BEAUTIFULLY DESIGNED SIMULATED RADER MAP FALLBACK                      */
          /* ====================================================================== */
          <div
            className="w-full h-full bg-[#faf9f6] relative select-none cursor-grab active:cursor-grabbing overflow-hidden"
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUpOrLeave}
            onMouseLeave={handleMouseUpOrLeave}
            id="simulated-map-interactive"
          >
            {/* Live Map Auth Failover Banner */}
            {mapAuthError && (
              <div className="absolute top-4 left-4 right-4 bg-amber-50/95 border border-amber-200 p-3.5 rounded-2xl flex items-start gap-2.5 text-amber-900 shadow-md z-30 max-w-lg mx-auto">
                <ShieldAlert className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                <div className="text-[10.5px] leading-relaxed">
                  <p className="font-bold font-serif italic text-xs mb-0.5 text-amber-950">Seamless Radar Fallback Active</p>
                  <p className="text-amber-800">
                    We detected a Google Maps key authentication error (<code>InvalidKeyMapError</code>) on your browser.
                    The <strong>Radar Grid</strong> is showing the same locations by distance instead.
                  </p>
                </div>
              </div>
            )}
            {/* Ambient grid markings */}
            <svg className="absolute inset-0 w-full h-full pointer-events-none">
              <defs>
                <pattern id="grid-pattern" width={40 * zoom} height={40 * zoom} patternUnits="userSpaceOnUse" x={pan.x % (40 * zoom)} y={pan.y % (40 * zoom)}>
                  <path d={`M ${40 * zoom} 0 L 0 0 0 ${40 * zoom}`} fill="none" stroke="rgba(141, 110, 80, 0.05)" strokeWidth="1" />
                </pattern>
                <pattern id="dot-pattern" width={10 * zoom} height={10 * zoom} patternUnits="userSpaceOnUse" x={pan.x % (10 * zoom)} y={pan.y % (10 * zoom)}>
                  <circle cx="1.5" cy="1.5" r="0.5" fill="rgba(141, 110, 80, 0.1)" />
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill="url(#dot-pattern)" />
              <rect width="100%" height="100%" fill="url(#grid-pattern)" />
            </svg>

            {/* Radar concentric circular rings representing exact Physical Distances */}
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
              {[1, 2, 5, 10, 20].map((dist) => {
                // Radius in pixels = distance in km * scale (40px/km at zoom 1)
                const radiusPx = dist * scale;
                return (
                  <div
                    key={dist}
                    className="absolute rounded-full border border-dashed border-editorial-accent/10 flex items-center justify-center"
                    style={{
                      width: `${radiusPx * 2}px`,
                      height: `${radiusPx * 2}px`,
                      left: `${pan.x}px`,
                      top: `${pan.y}px`,
                      transform: 'translate(-50%, -50%)',
                    }}
                  >
                    {/* Ring distance label */}
                    <span
                      className="absolute top-1 text-[9px] font-mono tracking-wider text-editorial-accent/40 font-semibold"
                      style={{ transform: `translateY(-${radiusPx}px)` }}
                    >
                      {dist} KM
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Target Marker: Elderly Relative */}
            {elderlyLocation && (() => {
              const pos = getCanvasCoords(elderlyLocation.lat, elderlyLocation.lng);
              return (
                <div
                  className="absolute left-1/2 top-1/2 z-10"
                  style={{ transform: `translate(calc(-50% + ${pos.x}px), calc(-50% + ${pos.y}px))` }}
                >
                  <div className="relative group flex flex-col items-center">
                    {/* Pulse Rings */}
                    {elderlyIsLive && <div className="absolute -inset-4 rounded-full bg-emerald-500/10 animate-ping" />}

                    {/* Visual Button Marker */}
                    <div className={`${elderlyIsLive ? 'bg-emerald-600' : 'bg-gray-500'} p-2.5 rounded-full border-2 border-white shadow-md text-white transition-transform duration-300 hover:scale-110 flex items-center justify-center`}>
                      <User className="w-5 h-5" />
                    </div>

                    {/* Popover Title banner */}
                    <div className="absolute top-11 bg-emerald-950/90 text-white font-serif italic text-xs px-2.5 py-1 rounded-full shadow-lg border border-emerald-400/20 flex items-center gap-1 whitespace-nowrap">
                      <span>{elderlyLabel}</span>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Static & Live Family Member locations */}
            {displayLocations.map((loc) => {
              const pos = getCanvasCoords(loc.lat, loc.lng);
              return (
                <div
                  key={loc.userId}
                  className="absolute left-1/2 top-1/2 z-10"
                  style={{ transform: `translate(calc(-50% + ${pos.x}px), calc(-50% + ${pos.y}px))` }}
                >
                  <div className="relative group flex flex-col items-center">
                    {loc.isLive && (
                      <div className="absolute -inset-3 rounded-full bg-amber-500/20 animate-ping" />
                    )}

                    <div className={`p-2 rounded-full border-2 border-white shadow-md text-white flex items-center justify-center transition-transform hover:scale-110 ${
                      loc.isLive ? 'bg-amber-500' : 'bg-blue-500'
                    }`}>
                      {loc.isLive ? <Radio className="w-4 h-4 animate-pulse" /> : <MapPin className="w-4 h-4" />}
                    </div>

                    {/* Caregiver Identity Tag */}
                    <div className="absolute top-10 bg-white border border-editorial-accent/15 text-editorial-accent font-sans font-bold text-[10px] px-2 py-0.5 rounded shadow-md whitespace-nowrap flex items-center gap-1">
                      <span>{loc.displayName}</span>
                      {loc.isLive && <span className="text-[8px] bg-amber-100 text-amber-800 px-1 rounded">LIVE</span>}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Bottom-left Radar Coordinates telemetry overlay */}
            <div className="absolute bottom-6 left-6 bg-white/95 border border-editorial-accent/15 px-4 py-3 rounded-2xl shadow-sm z-10 font-mono text-[10px] space-y-1">
              <p className="font-bold text-editorial-accent mb-0.5 border-b border-gray-100 pb-1 flex items-center gap-1">
                RADAR GRID
              </p>
              {center && <p className="text-gray-500"><span className="text-gray-700 font-bold">Center:</span> {targetLat.toFixed(4)}, {targetLng.toFixed(4)}</p>}
              <p className="text-gray-500"><span className="text-gray-700 font-bold">Scale:</span> 1 KM = {scale.toFixed(0)}px</p>
              <p className="text-gray-500"><span className="text-gray-700 font-bold">Zoom:</span> {(zoom * 100).toFixed(0)}%</p>
            </div>

            {/* Bottom-right interactive controls */}
            <div className="absolute bottom-6 right-6 flex flex-col gap-2 z-10">
              <button
                onClick={zoomIn}
                className="w-10 h-10 bg-white hover:bg-gray-50 border border-editorial-accent/10 rounded-xl shadow-md flex items-center justify-center text-gray-700 active:scale-95 transition"
                title="Zoom In"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                onClick={zoomOut}
                className="w-10 h-10 bg-white hover:bg-gray-50 border border-editorial-accent/10 rounded-xl shadow-md flex items-center justify-center text-gray-700 active:scale-95 transition"
                title="Zoom Out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                onClick={resetMap}
                className="w-10 h-10 bg-white hover:bg-gray-50 border border-editorial-accent/10 rounded-xl shadow-md flex items-center justify-center text-gray-700 active:scale-95 transition"
                title="Recenter Map"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          /* ====================================================================== */
          /* LIVE GOOGLE MAPS PLATFORM API INTEGRATION                              */
          /* ====================================================================== */
          <div className="w-full h-full relative flex flex-col md:flex-row" id="google-maps-api-frame">
            <div className="flex-1 min-h-[300px] relative">
              <APIProvider apiKey={activeKey} version="weekly">
                <Map
                  key={center ? 'located' : 'default'} // recentre once the first location arrives
                  defaultCenter={{ lat: targetLat, lng: targetLng }}
                  defaultZoom={11}
                  mapId="ATHEER_CARE_MAP"
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  style={{ width: '100%', height: '100%' }}
                >
                  {elderlyLocation && (
                    <AdvancedMarker position={elderlyLocation} title={elderlyLabel}>
                      <div className={`${elderlyIsLive ? 'bg-emerald-500' : 'bg-gray-500'} p-2 rounded-full border-2 border-white shadow-lg`}>
                        <User className="text-white w-6 h-6" />
                      </div>
                    </AdvancedMarker>
                  )}

                  {displayLocations.map((loc) => (
                    <AdvancedMarker
                      key={loc.userId}
                      position={{ lat: loc.lat, lng: loc.lng }}
                      title={`${loc.displayName}${loc.isLive ? ' (Live)' : ''}`}
                    >
                      <div className={`${loc.isLive ? 'bg-amber-500 animate-pulse' : 'bg-blue-500'} p-2 rounded-full border-2 border-white shadow-lg relative`}>
                        {loc.isLive ? (
                          <Radio className="text-white w-5 h-5" />
                        ) : (
                          <MapPin className="text-white w-5 h-5" />
                        )}
                        {loc.isLive && (
                          <span className="absolute -top-1 -right-1 flex h-3 w-3">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500"></span>
                          </span>
                        )}
                      </div>
                    </AdvancedMarker>
                  ))}
                </Map>
              </APIProvider>
            </div>

            {/* Diagnostic Control & Troubleshooting Panel */}
            <div className="w-full md:w-[320px] bg-gray-50 border-t md:border-t-0 md:border-l border-editorial-accent/10 p-5 flex flex-col justify-between overflow-y-auto max-h-[420px] md:max-h-none">
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-amber-600 flex-shrink-0" />
                  <h4 className="font-serif italic text-sm text-editorial-accent">G-Maps Troubleshooter</h4>
                </div>

                {/* Key Status Card */}
                <div className="bg-white p-3.5 rounded-xl border border-editorial-accent/10 shadow-sm space-y-2">
                  <div className="flex justify-between items-center text-[10.5px]">
                    <span className="text-gray-400 font-mono">ACTIVE KEY PREFIX:</span>
                    <span className="font-mono bg-gray-100 px-1 py-0.5 rounded font-semibold text-gray-700">
                      {activeKey ? `${activeKey.slice(0, 8)}...` : "None"}
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-[10.5px]">
                    <span className="text-gray-400 font-mono">FORMAT VALID:</span>
                    <span className={`font-bold flex items-center gap-1 ${hasValidFormat ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {hasValidFormat ? (
                        <>Format OK <CheckCircle2 className="w-3.5 h-3.5 inline text-emerald-500" /></>
                      ) : (
                        <>Invalid format <AlertCircle className="w-3.5 h-3.5 inline text-rose-500" /></>
                      )}
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-[10.5px]">
                    <span className="text-gray-400 font-mono">SOURCE:</span>
                    <span className="font-semibold text-gray-600 text-[10px]">
                      {localKeyOverride ? "🇺🇸 Temp Browser Override" : "⚙️ AI Studio Secret (.env)"}
                    </span>
                  </div>
                </div>

                {/* Temporary Override Form */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-gray-500 block">
                    PASTE KEY HERE TO TEST INSTANTLY:
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="password"
                      placeholder="AIzaSy..."
                      value={localKeyOverride}
                      onChange={(e) => handleSaveOverrideKey(e.target.value)}
                      className="flex-1 bg-white border border-editorial-accent/20 px-2.5 py-1.5 rounded-lg text-xs font-mono focus:outline-none focus:ring-1 focus:ring-editorial-accent"
                    />
                    {localKeyOverride && (
                      <button
                        onClick={handleClearOverride}
                        className="bg-gray-200 hover:bg-gray-300 px-2 py-1.5 rounded-lg text-[10px] font-serif italic text-gray-700 transition"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                  <p className="text-[9px] text-gray-400 leading-tight">
                    Saves locally to test. Useful for bypassing stale environment variables!
                  </p>
                </div>

                {/* Direct Instruction Box */}
                <div className="bg-amber-50/50 p-3 rounded-xl border border-amber-200/50 text-[10.5px] text-amber-900 space-y-1.5">
                  <span className="font-bold flex items-center gap-1 text-[11px]">
                    <HelpCircle className="w-3.5 h-3.5 text-amber-600 inline" />
                    How to fix InvalidKeyMapError:
                  </span>
                  <ol className="list-decimal list-inside space-y-1 text-[10px] text-amber-800 leading-tight">
                    <li>Your key <strong>must</strong> start with <code>AIzaSy...</code> and contain no spaces</li>
                    <li>Ensure <strong>Maps JavaScript API</strong> is enabled in your Google Cloud Library console</li>
                    <li>Ensure <strong>Billing is active</strong> on your GCP project (Maps strictly requires billing initialized)</li>
                    <li>Remove any restrict headers that block development domains</li>
                  </ol>
                </div>
              </div>

              {/* simulated fallback callout */}
              <div className="mt-4 pt-3 border-t border-editorial-accent/10">
                <button
                  onClick={() => setUseSimulated(true)}
                  className="w-full py-2 bg-editorial-accent text-white text-xs font-serif italic rounded-xl hover:bg-editorial-ink transition shadow-sm"
                >
                  Switch to Radar Grid
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function ClosestResponder({ target, liveLocations, now }: { target?: Point; liveLocations: UserLocation[]; now: Date }) {
  const closest = target && closestTo(target, liveLocations);

  if (!closest) {
    return (
      <p className="text-sm text-gray-500">
        {target ? 'No family member is sharing their location.' : 'Waiting for a location to measure from.'}
      </p>
    );
  }

  const { location, km } = closest;
  return (
    <div className="bg-amber-50 border border-amber-200 p-4 rounded-xl">
      <p className="text-amber-900 font-semibold">{location.displayName}</p>
      <p className="text-amber-700 text-sm">
        {km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`} away in a straight line
        {!isFresh(location.updatedAt, now) && `, last seen ${formatDistanceToNow(new Date(location.updatedAt), { addSuffix: true })}`}
      </p>
    </div>
  );
}
