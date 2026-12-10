import { useEffect, useRef, useState } from 'react';
import { BarChart3, Check, Copy, Play, Square } from 'lucide-react';
import { useTheme } from '@/hooks/useTheme';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useSimulationStore } from '@/store/useSimulationStore';
import type {
  BenchmarkPointResult,
  WorkerCommand,
  WorkerEvent,
} from '@/types/simulation';

const SCALES = [50, 150, 300, 500] as const;

export function BenchmarkModal() {
  const {
    benchmarkModalOpen,
    setBenchmarkModalOpen,
    domain,
    scenario,
    params,
  } = useSimulationStore();

  const [results, setResults] = useState<BenchmarkPointResult[]>([]);
  const [running, setRunning] = useState(false);
  const [activeScale, setActiveScale] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const workerRef = useRef<Worker | null>(null);
  const cancelRef = useRef(false);

  const stopWorker = () => {
    cancelRef.current = true;
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
    setRunning(false);
    setActiveScale(null);
  };

  useEffect(() => {
    if (!benchmarkModalOpen) {
      stopWorker();
    }
    return () => stopWorker();
  }, [benchmarkModalOpen]);

  const runSweep = () => {
    stopWorker();
    cancelRef.current = false;
    setResults([]);
    setRunning(true);

    const worker = new Worker(
      new URL('../../workers/anneal.worker.ts', import.meta.url),
      { type: 'module' }
    );
    workerRef.current = worker;

    let idx = 0;

    const dispatchNext = () => {
      if (cancelRef.current || idx >= SCALES.length) {
        worker.terminate();
        workerRef.current = null;
        setRunning(false);
        setActiveScale(null);
        return;
      }
      const scale = SCALES[idx];
      setActiveScale(scale);
      const cmd: WorkerCommand = {
        type: 'BENCHMARK_POINT',
        payload: {
          domain,
          scenarioId: scenario.id,
          nodeScale: scale,
          assetCount: params.assetCount,
          params,
        },
      };
      worker.postMessage(cmd);
    };

    worker.onmessage = (e: MessageEvent<WorkerEvent>) => {
      if (e.data.type === 'BENCHMARK_RESULT') {
        const res = e.data.payload;
        setResults((prev) => [...prev, res]);
        idx++;
        setTimeout(dispatchNext, 40);
      }
    };

    dispatchNext();
  };

  const copyJson = async () => {
    const payload = {
      domain,
      scenario: scenario.id,
      trotterSlices: params.trotterSlices,
      results,
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <Dialog open={benchmarkModalOpen} onOpenChange={setBenchmarkModalOpen}>
      <DialogContent className="border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] sm:max-w-2xl">
        <DialogHeader>
          <div className="flex items-center justify-between gap-2 pr-6">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)]">
                <BarChart3 className="h-3.5 w-3.5 text-[var(--accent-quantum)]" />
              </span>
              <DialogTitle className="font-display text-base tracking-[-0.02em]">
                Scale Stress-Benchmark (50 → 500 Nodes)
              </DialogTitle>
            </div>
            <span className="font-mono text-[10px] uppercase text-[var(--ink-muted)]">
              {domain} · {scenario.name}
            </span>
          </div>
          <DialogDescription className="font-mono text-[11px] text-[var(--ink-secondary)] pt-1">
            Live in-browser sweep comparing Classical Heuristic vs. Quantum-Inspired solver across increasing combinatorial scale.
          </DialogDescription>
        </DialogHeader>

        {/* Action Bar */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {!running ? (
              <Button
                type="button"
                size="sm"
                onClick={runSweep}
                className="h-8 gap-1.5 rounded-[4px] bg-[var(--accent-quantum)] hover:opacity-90 text-white font-mono text-[11px] font-semibold cursor-pointer"
              >
                <Play className="h-3 w-3 fill-current" />
                <span>RUN 4-POINT SWEEP</span>
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={stopWorker}
                className="h-8 gap-1.5 rounded-[4px] border-[var(--accent-classical)] text-[var(--accent-classical)] font-mono text-[11px] font-semibold cursor-pointer"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>CANCEL ({activeScale}N...)</span>
              </Button>
            )}
          </div>

          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={results.length === 0}
            onClick={copyJson}
            className="h-8 gap-1.5 rounded-[4px] border-[var(--border-hairline)] bg-[var(--bg-recessed)] font-mono text-[11px] cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-[var(--accent-ground)]" />
                <span>COPIED</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                <span>COPY BENCHMARK JSON</span>
              </>
            )}
          </Button>
        </div>

        {/* Engineering Results Table */}
        <div className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-recessed)] font-mono text-[9px] font-semibold text-[var(--ink-secondary)] uppercase">
                <th className="px-3 py-2">Nodes</th>
                <th className="px-3 py-2">Classical H</th>
                <th className="px-3 py-2">Quantum H</th>
                <th className="px-3 py-2">Energy Gain</th>
                <th className="px-3 py-2">Solve Time</th>
                <th className="px-3 py-2">Primary KPI Delta</th>
              </tr>
            </thead>
            <tbody className="font-tabular text-[11px]">
              {SCALES.map((scale) => {
                const row = results.find((r) => r.nodeScale === scale);
                const isRunningThis = running && activeScale === scale;
                return (
                  <tr
                    key={scale}
                    className="border-b last:border-b-0 border-[var(--border-hairline)]"
                  >
                    <td className="px-3 py-2 font-semibold text-[var(--ink-primary)]">
                      {scale}
                    </td>
                    <td className="px-3 py-2 text-[var(--accent-classical)]">
                      {row ? row.classicalEnergy.toFixed(1) : isRunningThis ? '...' : '—'}
                    </td>
                    <td className="px-3 py-2 text-[var(--accent-quantum)] font-semibold">
                      {row ? row.quantumEnergy.toFixed(1) : isRunningThis ? '...' : '—'}
                    </td>
                    <td className="px-3 py-2 text-[var(--accent-ground)] font-semibold">
                      {row ? `+${row.energyGainPct.toFixed(1)}%` : '—'}
                    </td>
                    <td className="px-3 py-2 text-[var(--ink-primary)]">
                      {row ? `${row.solveTimeMs} ms` : '—'}
                    </td>
                    <td className="px-3 py-2 text-[var(--ink-secondary)]">
                      {row ? row.primaryKpiDelta : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Dual-Axis Architectural SVG Chart */}
        <DualAxisBenchmarkChart results={results} />
      </DialogContent>
    </Dialog>
  );
}

function DualAxisBenchmarkChart({ results }: { results: BenchmarkPointResult[] }) {
  const { isDark } = useTheme();
  const axisStroke = isDark ? '#252C3B' : '#D8D4C9';
  const labelStroke = isDark ? '#9BA3B4' : '#575B62';
  const groundHex = isDark ? '#10B981' : '#009965';
  const groundFill = isDark ? 'rgba(16, 185, 129, 0.25)' : 'rgba(0, 153, 101, 0.25)';
  const quantumHex = isDark ? '#3B82F6' : '#0047FF';
  const w = 540;
  const h = 132;
  const padL = 42;
  const padR = 46;
  const padT = 18;
  const padB = 24;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const maxGain = Math.max(20, ...results.map((r) => r.energyGainPct * 1.15));
  const maxTime = Math.max(100, ...results.map((r) => r.solveTimeMs * 1.15));

  return (
    <div className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] p-2.5">
      <div className="flex items-center justify-between font-mono text-[9px] mb-1">
        <span className="text-[var(--accent-ground)] font-semibold">
          ■ ENERGY GAIN (%)
        </span>
        <span className="text-[var(--ink-muted)]">SCALE SCALING PROFILE</span>
        <span className="text-[var(--accent-quantum)] font-semibold">
          ● SOLVE TIME (ms)
        </span>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[132px]">
        <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke={axisStroke} strokeWidth="1" />
        <line x1={w - padR} y1={padT} x2={w - padR} y2={padT + plotH} stroke={axisStroke} strokeWidth="1" />
        <line x1={padL} y1={padT + plotH} x2={w - padR} y2={padT + plotH} stroke={axisStroke} strokeWidth="1" />

        {/* Y-Axis Labels */}
        <text x={padL - 6} y={padT + 4} textAnchor="end" fontSize="8" fontFamily="JetBrains Mono, monospace" fill={groundHex}>
          {maxGain.toFixed(0)}%
        </text>
        <text x={padL - 6} y={padT + plotH} textAnchor="end" fontSize="8" fontFamily="JetBrains Mono, monospace" fill={groundHex}>
          0%
        </text>
        <text x={w - padR + 6} y={padT + 4} textAnchor="start" fontSize="8" fontFamily="JetBrains Mono, monospace" fill={quantumHex}>
          {maxTime.toFixed(0)}ms
        </text>
        <text x={w - padR + 6} y={padT + plotH} textAnchor="start" fontSize="8" fontFamily="JetBrains Mono, monospace" fill={quantumHex}>
          0ms
        </text>

        {/* X-axis Scale Ticks */}
        {SCALES.map((scale, idx) => {
          const cx = padL + ((idx + 0.5) / SCALES.length) * plotW;
          const row = results.find((r) => r.nodeScale === scale);
          const barH = row ? (row.energyGainPct / maxGain) * plotH : 0;
          return (
            <g key={scale}>
              {row && (
                <rect
                  x={cx - 18}
                  y={padT + plotH - barH}
                  width={36}
                  height={Math.max(2, barH)}
                  rx="2"
                  fill={groundFill}
                  stroke={groundHex}
                  strokeWidth="1.25"
                />
              )}
              <text
                x={cx}
                y={h - 6}
                textAnchor="middle"
                fontSize="9"
                fontFamily="JetBrains Mono, monospace"
                fill={labelStroke}
              >
                {scale}N
              </text>
            </g>
          );
        })}

        {/* Solve Time Line */}
        {results.length >= 2 && (
          <path
            d={results
              .map((r, i) => {
                const scaleIdx = SCALES.indexOf(r.nodeScale as (typeof SCALES)[number]);
                const cx = padL + (((scaleIdx >= 0 ? scaleIdx : i) + 0.5) / SCALES.length) * plotW;
                const cy = padT + plotH - (r.solveTimeMs / maxTime) * plotH;
                return `${i === 0 ? 'M' : 'L'}${cx.toFixed(1)},${cy.toFixed(1)}`;
              })
              .join(' ')}
            fill="none"
            stroke={quantumHex}
            strokeWidth="1.75"
          />
        )}
        {results.map((r, i) => {
          const scaleIdx = SCALES.indexOf(r.nodeScale as (typeof SCALES)[number]);
          const cx = padL + (((scaleIdx >= 0 ? scaleIdx : i) + 0.5) / SCALES.length) * plotW;
          const cy = padT + plotH - (r.solveTimeMs / maxTime) * plotH;
          return <circle key={r.nodeScale} cx={cx} cy={cy} r="3.5" fill={quantumHex} />;
        })}
      </svg>
    </div>
  );
}
