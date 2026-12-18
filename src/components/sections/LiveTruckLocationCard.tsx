import { useEffect, useState } from 'react';
import { MapPin, Navigation, Pause, Play } from 'lucide-react';
import { TruckIcon } from '@/components/icons/LogisticsIcons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { getCorridorLandmarks } from '@/data/defaultVizagShipments';
import { useSimulationStore } from '@/store/useSimulationStore';
import type { TruckLiveStatus } from '@/types/simulation';
import { cn } from '@/lib/utils';

const TRUCK_IDS = Array.from({ length: 14 }, (_, i) => `T${i + 1}`);
const STATUS_OPTIONS: TruckLiveStatus[] = [
  'En Route',
  'Loading',
  'Delayed',
  'At Depot',
];

const STATUS_BADGE_CLS: Record<TruckLiveStatus, string> = {
  'En Route': 'border-[#10B981]/50 bg-[#10B981]/12 text-[#10B981]',
  Loading: 'border-[#3B82F6]/50 bg-[#3B82F6]/12 text-[#3B82F6]',
  Delayed: 'border-[#F59E0B]/50 bg-[#F59E0B]/12 text-[#F59E0B]',
  'At Depot': 'border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--ink-secondary)]',
};

export function LiveTruckLocationCard() {
  const {
    scenario,
    truckLocations,
    updateTruckLocation,
    simulateLiveMovement,
    setSimulateLiveMovement,
    setActiveSection,
  } = useSimulationStore();

  const landmarks = getCorridorLandmarks(scenario.id);
  const [selectedTruck, setSelectedTruck] = useState<string>('T1');
  const currentEntry = truckLocations[selectedTruck];

  const [latInput, setLatInput] = useState<string>(() =>
    currentEntry ? currentEntry.lat.toFixed(4) : '17.7041'
  );
  const [lngInput, setLngInput] = useState<string>(() =>
    currentEntry ? currentEntry.lng.toFixed(4) : '83.2976'
  );
  const [labelInput, setLabelInput] = useState<string>(() =>
    currentEntry?.locationLabel ?? 'VIZAG-AP CORE'
  );
  const [statusInput, setStatusInput] = useState<TruckLiveStatus>(
    currentEntry?.status ?? 'At Depot'
  );
  const [coordError, setCoordError] = useState<string>('');

  useEffect(() => {
    const entry = truckLocations[selectedTruck];
    if (!entry) return;
    setLatInput(entry.lat.toFixed(4));
    setLngInput(entry.lng.toFixed(4));
    setLabelInput(entry.locationLabel);
    setStatusInput(entry.status);
    setCoordError('');
  }, [selectedTruck, truckLocations]);

  const handleLandmarkSelect = (idxStr: string) => {
    if (idxStr === '') return;
    const lm = landmarks[Number(idxStr)];
    if (!lm) return;
    const nextStatus: TruckLiveStatus =
      lm.label === landmarks[0]?.label ? 'At Depot' : 'En Route';
    setLatInput(lm.lat.toFixed(4));
    setLngInput(lm.lng.toFixed(4));
    setLabelInput(lm.label);
    setStatusInput(nextStatus);
    setCoordError('');
    updateTruckLocation(selectedTruck, {
      lat: lm.lat,
      lng: lm.lng,
      locationLabel: lm.label,
      status: nextStatus,
    });
  };

  const handleStatusChange = (nextStatus: TruckLiveStatus) => {
    setStatusInput(nextStatus);
    updateTruckLocation(selectedTruck, { status: nextStatus });
  };

  const handleApplyCoords = (e: React.FormEvent) => {
    e.preventDefault();
    const lat = Number(latInput);
    const lng = Number(lngInput);
    const label = labelInput.trim() || `${lat.toFixed(3)}, ${lng.toFixed(3)}`;
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      setCoordError('Latitude must be between -90 and 90.');
      return;
    }
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
      setCoordError('Longitude must be between -180 and 180.');
      return;
    }
    setCoordError('');
    updateTruckLocation(selectedTruck, {
      lat,
      lng,
      locationLabel: label,
      status: statusInput,
    });
  };

  const updatedTime = currentEntry?.updatedAt
    ? new Date(currentEntry.updatedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '—';

  return (
    <section
      aria-label="Live Truck Location"
      className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <TruckIcon className="h-4 w-4 text-[var(--accent-quantum)]" />
          <h2 className="font-display text-sm font-medium text-[var(--ink-primary)]">
            Live Truck Location
          </h2>
          <Badge
            variant="outline"
            className="rounded border-[var(--border-hairline)] bg-[var(--bg-recessed)] font-mono text-[10px] text-[var(--ink-secondary)]"
          >
            Simulated Telemetry
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={simulateLiveMovement ? 'default' : 'outline'}
            size="sm"
            onClick={() => setSimulateLiveMovement(!simulateLiveMovement)}
            className={cn(
              'h-8 gap-1.5 font-mono text-[11px] cursor-pointer',
              simulateLiveMovement
                ? 'bg-[#10B981] hover:bg-[#059669] text-[#FFFFFF]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--ink-primary)]'
            )}
          >
            {simulateLiveMovement ? (
              <>
                <Pause className="h-3.5 w-3.5 fill-current" />
                <span>Stop Simulated Movement</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-current text-[var(--accent-ground)]" />
                <span>Simulate Live Movement</span>
              </>
            )}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setActiveSection('routing')}
            className="h-8 gap-1.5 font-mono text-[11px] border-[var(--border-hairline)] bg-[var(--bg-surface)] cursor-pointer"
          >
            <Navigation className="h-3.5 w-3.5 text-[var(--accent-quantum)]" />
            <span>Track on Route Map</span>
          </Button>
        </div>
      </div>

      {/* Interactive Controls */}
      <form
        onSubmit={handleApplyCoords}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end"
      >
        <label className="space-y-1">
          <span className="block font-mono text-[10px] text-[var(--ink-secondary)]">
            Truck ID
          </span>
          <select
            aria-label="Select Truck ID"
            value={selectedTruck}
            onChange={(e) => setSelectedTruck(e.target.value)}
            className="w-full h-8 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 font-mono text-[11px] text-[var(--ink-primary)] cursor-pointer"
          >
            {TRUCK_IDS.map((id) => {
              const entry = truckLocations[id];
              return (
                <option key={id} value={id}>
                  {id} · {entry?.status ?? 'At Depot'}
                </option>
              );
            })}
          </select>
        </label>

        <label className="space-y-1">
          <span className="block font-mono text-[10px] text-[var(--ink-secondary)]">
            Preset Landmark
          </span>
          <select
            aria-label="Select Preset Landmark"
            value=""
            onChange={(e) => handleLandmarkSelect(e.target.value)}
            className="w-full h-8 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 font-mono text-[11px] text-[var(--ink-primary)] cursor-pointer"
          >
            <option value="">Choose landmark...</option>
            {landmarks.map((lm, idx) => (
              <option key={lm.label} value={idx}>
                {lm.label}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="block font-mono text-[10px] text-[var(--ink-secondary)]">
            Status
          </span>
          <select
            aria-label="Truck Status"
            value={statusInput}
            onChange={(e) => handleStatusChange(e.target.value as TruckLiveStatus)}
            className="w-full h-8 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 font-mono text-[11px] text-[var(--ink-primary)] cursor-pointer"
          >
            {STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="block font-mono text-[10px] text-[var(--ink-secondary)]">
            Latitude
          </span>
          <input
            type="number"
            step="0.0001"
            value={latInput}
            onChange={(e) => setLatInput(e.target.value)}
            aria-label="Truck Latitude"
            className="w-full h-8 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 font-tabular text-[11px] text-[var(--ink-primary)]"
          />
        </label>

        <label className="space-y-1">
          <span className="block font-mono text-[10px] text-[var(--ink-secondary)]">
            Longitude
          </span>
          <input
            type="number"
            step="0.0001"
            value={lngInput}
            onChange={(e) => setLngInput(e.target.value)}
            aria-label="Truck Longitude"
            className="w-full h-8 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 font-tabular text-[11px] text-[var(--ink-primary)]"
          />
        </label>

        <Button
          type="submit"
          className="h-8 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] font-mono text-[11px] font-medium cursor-pointer"
        >
          Apply Location
        </Button>
      </form>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
        <label className="flex items-center gap-2">
          <span className="font-mono text-[10px] text-[var(--ink-secondary)] shrink-0">
            Location Label:
          </span>
          <input
            type="text"
            value={labelInput}
            onChange={(e) => setLabelInput(e.target.value)}
            aria-label="Location Label"
            className="flex-1 h-7 rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2 font-mono text-[11px] text-[var(--ink-primary)]"
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)]/60 px-3 py-1.5 font-tabular text-[11px]">
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <MapPin className="h-3.5 w-3.5 text-[var(--accent-quantum)] shrink-0" />
            <span className="font-semibold text-[var(--ink-primary)]">
              {selectedTruck}
            </span>
            <span className="text-[var(--ink-secondary)] truncate">
              {currentEntry?.locationLabel ?? 'VIZAG-AP CORE'}
            </span>
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[10px] text-[var(--ink-muted)]">
              {currentEntry
                ? `${currentEntry.lat.toFixed(4)}, ${currentEntry.lng.toFixed(4)}`
                : '—'}
            </span>
            <span
              className={cn(
                'rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-medium',
                STATUS_BADGE_CLS[currentEntry?.status ?? 'At Depot']
              )}
            >
              {currentEntry?.status ?? 'At Depot'}
            </span>
            <span className="text-[10px] text-[var(--ink-muted)]">{updatedTime}</span>
          </div>
        </div>
      </div>

      {coordError && (
        <p role="alert" className="font-mono text-[11px] text-[var(--accent-disruption)]">
          {coordError}
        </p>
      )}
    </section>
  );
}
