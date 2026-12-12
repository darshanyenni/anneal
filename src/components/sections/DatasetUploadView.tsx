import { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileJson,
  FileSpreadsheet,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { DisruptionIcon } from '@/components/icons/LogisticsIcons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { getCorridorBounds } from '@/engine/geoProjection';
import { annealWorkerClient } from '@/engine/workerClient';
import {
  useSimulationStore,
  type CsvShipmentInput,
} from '@/store/useSimulationStore';
import { exportScenarioCsv, exportScenarioJson } from '@/utils/exportState';

const TARGET_FIELDS = [
  'id',
  'name',
  'lat',
  'lng',
  'demand',
  'priority',
  'windowStart',
  'windowEnd',
] as const;

type TargetField = (typeof TARGET_FIELDS)[number];

export function DatasetUploadView() {
  const {
    domain,
    scenario,
    params,
    disruptions,
    datasetSource,
    applyUploadedDataset,
    resetToDemoDataset,
  } = useSimulationStore();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [filename, setFilename] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Record<TargetField, number>>({
    id: 0,
    name: 1,
    lat: 2,
    lng: 3,
    demand: 4,
    priority: 5,
    windowStart: 6,
    windowEnd: 7,
  });
  const [validationError, setValidationError] = useState('');
  const [appliedBanner, setAppliedBanner] = useState('');

  const handleDownloadSample = () => {
    const b = getCorridorBounds(scenario.id);
    const lines = ['id,name,lat,lng,demand,priority,windowStart,windowEnd'];
    for (let i = 1; i <= 15; i++) {
      const lat = (b.minLat + ((b.maxLat - b.minLat) * (0.15 + ((i * 19) % 70) / 100))).toFixed(4);
      const lng = (b.minLng + ((b.maxLng - b.minLng) * (0.15 + ((i * 29) % 70) / 100))).toFixed(4);
      const demand = 6 + ((i * 5) % 14);
      const pri = (i % 3) + 1;
      lines.push(`SHP-${i},STOP-${String(i).padStart(2, '0')},${lat},${lng},${demand},${pri},8,17`);
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `anneal-sample-${scenario.id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const parseCsvFile = (file: File) => {
    setValidationError('');
    setAppliedBanner('');
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        setValidationError('CSV must include a header row and at least 1 data row.');
        return;
      }
      const cols = lines[0].split(',').map((c) => c.trim());
      const body = lines.slice(1).map((l) => l.split(',').map((c) => c.trim()));
      setFilename(file.name);
      setHeaders(cols);
      setRawRows(body);

      const nextMap = { ...mapping };
      for (const field of TARGET_FIELDS) {
        const idx = cols.findIndex((c) => c.toLowerCase() === field.toLowerCase());
        if (idx >= 0) nextMap[field] = idx;
      }
      setMapping(nextMap);
    };
    reader.readAsText(file);
  };

  const handleApplyDataset = () => {
    setValidationError('');
    setAppliedBanner('');
    if (rawRows.length === 0) {
      setValidationError('Upload a CSV file before applying.');
      return;
    }

    const seenIds = new Set<string>();
    const validated: CsvShipmentInput[] = [];

    for (let i = 0; i < rawRows.length; i++) {
      const row = rawRows[i];
      const id = (row[mapping.id] ?? '').trim();
      const name = (row[mapping.name] ?? '').trim();
      const lat = Number(row[mapping.lat]);
      const lng = Number(row[mapping.lng]);
      const demand = Number(row[mapping.demand]);
      const priRaw = Number(row[mapping.priority] ?? 2);
      const wStart = Number(row[mapping.windowStart] ?? 8);
      const wEnd = Number(row[mapping.windowEnd] ?? 17);

      if (!id || !name) {
        setValidationError(`Row ${i + 2}: Missing required id or name.`);
        return;
      }
      if (seenIds.has(id)) {
        setValidationError(`Row ${i + 2}: Duplicate shipment ID "${id}".`);
        return;
      }
      seenIds.add(id);

      if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
        setValidationError(`Row ${i + 2}: Invalid latitude or longitude.`);
        return;
      }
      if (!Number.isFinite(demand) || demand <= 0) {
        setValidationError(`Row ${i + 2}: Demand must be a positive number.`);
        return;
      }

      const priority = (priRaw === 3 ? 3 : priRaw === 1 ? 1 : 2) as 1 | 2 | 3;
      validated.push({
        id,
        name,
        lat,
        lng,
        demand,
        priority,
        windowStart: Number.isFinite(wStart) ? wStart : 8,
        windowEnd: Number.isFinite(wEnd) ? wEnd : 17,
      });
    }

    applyUploadedDataset(filename, validated);
    setAppliedBanner(`Loaded ${validated.length} validated shipments from ${filename}.`);
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-[var(--bg-canvas)] p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-xl font-medium text-[var(--ink-primary)]">
                Dataset Upload &amp; Export
              </h1>
              <Badge
                variant="outline"
                className={
                  datasetSource.kind === 'uploaded'
                    ? 'border-[var(--accent-ground)] text-[var(--accent-ground)] font-mono text-[10px]'
                    : 'border-[var(--border-hairline)] text-[var(--ink-secondary)] font-mono text-[10px]'
                }
              >
                {datasetSource.kind === 'uploaded'
                  ? `Uploaded Dataset (${datasetSource.filename})`
                  : `Built-in Demo Scenario (${datasetSource.label})`}
              </Badge>
            </div>
            <p className="text-[13px] text-[var(--ink-secondary)]">
              Client-side CSV import with coordinate validation, column mapping, and operational export
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={handleDownloadSample}
              className="h-8 gap-1.5 font-mono text-[11px] border-[var(--border-hairline)] bg-[var(--bg-surface)] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-[var(--accent-quantum)]" />
              <span>Download Sample CSV Template</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                resetToDemoDataset();
                setAppliedBanner('');
                setValidationError('');
              }}
              className="h-8 gap-1.5 font-mono text-[11px] border-[var(--border-hairline)] bg-[var(--bg-surface)] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset to Demo Dataset</span>
            </Button>
          </div>
        </div>

        {/* Upload Dropzone */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) parseCsvFile(f);
          }}
          onClick={() => fileInputRef.current?.click()}
          className="rounded-lg border-2 border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center space-y-2 hover:border-[var(--accent-quantum)] transition-colors cursor-pointer"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) parseCsvFile(f);
            }}
          />
          <Upload className="h-6 w-6 text-[var(--accent-quantum)] mx-auto" />
          <div className="font-display text-sm font-medium text-[var(--ink-primary)]">
            {filename ? `Selected: ${filename} (${rawRows.length} rows)` : 'Drop a .csv dataset here or click to browse'}
          </div>
          <div className="font-mono text-[11px] text-[var(--ink-muted)]">
            Required columns: id, name, lat, lng, demand, priority, windowStart, windowEnd
          </div>
        </div>

        {validationError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-md border border-[var(--accent-disruption)] bg-[var(--accent-disruption)]/10 px-3 py-2 font-mono text-[11px] text-[var(--accent-disruption)]"
          >
            <DisruptionIcon className="h-4 w-4 shrink-0" />
            <span>{validationError}</span>
          </div>
        )}

        {appliedBanner && (
          <div className="flex items-center gap-2 rounded-md border border-[var(--accent-ground)] bg-[var(--accent-ground)]/10 px-3 py-2 font-mono text-[11px] text-[var(--accent-ground)]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{appliedBanner}</span>
          </div>
        )}

        {/* Column Mapping & Preview */}
        {headers.length > 0 && (
          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-mono text-[11px] font-medium text-[var(--ink-primary)]">
                Column Mapping &amp; Preview (First 10 Rows)
              </div>
              <Button
                type="button"
                onClick={handleApplyDataset}
                className="h-8 bg-[var(--accent-quantum)] text-white font-mono text-[11px] cursor-pointer"
              >
                Apply Dataset ({rawRows.length} rows)
              </Button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {TARGET_FIELDS.map((field) => (
                <label key={field} className="space-y-1">
                  <span className="font-mono text-[10px] text-[var(--ink-secondary)]">
                    {field}
                  </span>
                  <select
                    value={mapping[field]}
                    onChange={(e) =>
                      setMapping((m) => ({ ...m, [field]: Number(e.target.value) }))
                    }
                    className="w-full h-7 rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2 font-mono text-[11px]"
                  >
                    {headers.map((h, i) => (
                      <option key={`${field}-${i}`} value={i}>
                        {h}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>

            <div className="overflow-x-auto border border-[var(--border-hairline)] rounded-md">
              <table className="w-full text-left border-collapse font-tabular text-[11px]">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-recessed)]">
                    {headers.map((h, i) => (
                      <th key={i} className="py-1.5 px-2.5 font-medium text-[var(--ink-secondary)]">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {rawRows.slice(0, 10).map((row, rIdx) => (
                    <tr key={rIdx}>
                      {headers.map((_, cIdx) => (
                        <td key={cIdx} className="py-1.5 px-2.5 text-[var(--ink-primary)]">
                          {row[cIdx] ?? ''}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Export Current Plan */}
        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-mono text-[12px] font-medium text-[var(--ink-primary)]">
              Export Current Operational Plan
            </div>
            <div className="text-[12px] text-[var(--ink-secondary)]">
              Download active routes, warehouse allocations, or dock schedules computed by the solver
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                exportScenarioCsv(
                  { domain, scenario, params },
                  annealWorkerClient.getLatestSnapshot()
                )
              }
              className="h-8 gap-1.5 font-mono text-[11px] border-[var(--border-hairline)] cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--accent-ground)]" />
              <span>Export CSV</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                exportScenarioJson(
                  { domain, scenario, params, disruptions },
                  annealWorkerClient.getLatestSnapshot()
                )
              }
              className="h-8 gap-1.5 font-mono text-[11px] border-[var(--border-hairline)] cursor-pointer"
            >
              <FileJson className="h-3.5 w-3.5 text-[var(--accent-quantum)]" />
              <span>Export JSON</span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
