import { useTheme } from '@/hooks/useTheme';
import type { OscilloscopePoint, SimulationStatus } from '@/types/simulation';

interface ConvergenceChartProps {
  history: OscilloscopePoint[];
  chaosEvents: number[];
  status: SimulationStatus;
}

export function ConvergenceChart({
  history,
  chaosEvents,
  status,
}: ConvergenceChartProps) {
  const { isDark } = useTheme();
  const w = 264;
  const h = 84;
  const padL = 6;
  const padR = 6;
  const padT = 12;
  const padB = 14;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  if (history.length < 2) {
    return (
      <div className="h-[116px] w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] p-2 flex flex-col justify-between">
        <div className="flex items-center justify-between font-mono text-[9px] text-[var(--ink-secondary)]">
          <span>CONVERGENCE H(t)</span>
          <span className="text-[var(--ink-muted)]">STANDBY</span>
        </div>
        <div className="flex-1 flex items-center justify-center font-mono text-[10px] text-[var(--ink-muted)]">
          IGNITE ANNEAL TO RECORD
        </div>
      </div>
    );
  }

  let minE = Infinity;
  let maxE = -Infinity;
  for (const pt of history) {
    if (pt.classicalE < minE) minE = pt.classicalE;
    if (pt.quantumE < minE) minE = pt.quantumE;
    if (pt.classicalE > maxE) maxE = pt.classicalE;
    if (pt.quantumE > maxE) maxE = pt.quantumE;
  }
  const spanE = Math.max(1, maxE - minE);
  const firstStep = history[0].step;
  const lastStep = history[history.length - 1].step;
  const stepSpan = Math.max(1, lastStep - firstStep);

  const toX = (step: number) => padL + ((step - firstStep) / stepSpan) * plotW;
  const toY = (e: number) => padT + plotH - ((e - minE) / spanE) * plotH;

  const classicalPath = history
    .map((pt, i) => `${i === 0 ? 'M' : 'L'}${toX(pt.step).toFixed(1)},${toY(pt.classicalE).toFixed(1)}`)
    .join(' ');

  const quantumPath = history
    .map((pt, i) => `${i === 0 ? 'M' : 'L'}${toX(pt.step).toFixed(1)},${toY(pt.quantumE).toFixed(1)}`)
    .join(' ');

  const areaPath = `${quantumPath} L${toX(lastStep).toFixed(1)},${(padT + plotH).toFixed(1)} L${toX(firstStep).toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

  const gridStroke = isDark ? '#252C3B' : '#D8D4C9';
  const labelFill = isDark ? '#5E6678' : '#8C9099';
  const cStroke = isDark ? '#FF4D2E' : '#FF3B00';
  const qStroke =
    status === 'converged'
      ? isDark
        ? '#10B981'
        : '#009965'
      : isDark
        ? '#3B82F6'
        : '#0047FF';
  const qFill =
    status === 'converged'
      ? isDark
        ? 'rgba(16, 185, 129, 0.12)'
        : 'rgba(0, 153, 101, 0.09)'
      : isDark
        ? 'rgba(59, 130, 246, 0.12)'
        : 'rgba(0, 71, 255, 0.09)';

  return (
    <div className="h-[116px] w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] p-2 flex flex-col justify-between">
      <div className="flex items-center justify-between font-tabular text-[9px]">
        <span className="font-mono font-semibold text-[var(--ink-secondary)]">
          CONVERGENCE H(t)
        </span>
        <div className="flex items-center gap-2 text-[var(--ink-muted)]">
          <span>H₀:{maxE.toFixed(0)}</span>
          <span>Hₘᵢₙ:{minE.toFixed(0)}</span>
        </div>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[84px] overflow-visible">
        <line x1={padL} y1={padT} x2={w - padR} y2={padT} stroke={gridStroke} strokeWidth="0.75" />
        <line
          x1={padL}
          y1={padT + plotH / 2}
          x2={w - padR}
          y2={padT + plotH / 2}
          stroke={gridStroke}
          strokeWidth="0.75"
          strokeDasharray="2 2"
        />
        <line
          x1={padL}
          y1={padT + plotH}
          x2={w - padR}
          y2={padT + plotH}
          stroke={gridStroke}
          strokeWidth="0.75"
        />

        <path d={areaPath} fill={qFill} />

        <path
          d={classicalPath}
          fill="none"
          stroke={cStroke}
          strokeWidth="1.25"
          strokeDasharray="4 3"
        />

        <path d={quantumPath} fill="none" stroke={qStroke} strokeWidth="1.65" />

        {chaosEvents
          .filter((step) => step >= firstStep && step <= lastStep)
          .map((step, idx) => {
            const cx = toX(step);
            return (
              <g key={`${step}-${idx}`}>
                <line
                  x1={cx}
                  y1={padT - 2}
                  x2={cx}
                  y2={padT + plotH}
                  stroke={cStroke}
                  strokeWidth="1"
                  strokeDasharray="2 2"
                />
                <text
                  x={cx}
                  y={padT - 3}
                  textAnchor="middle"
                  fontSize="8"
                  fill={cStroke}
                >
                  ⚡
                </text>
              </g>
            );
          })}

        <text
          x={padL}
          y={h - 2}
          fontSize="8"
          fontFamily="JetBrains Mono, monospace"
          fill={labelFill}
        >
          STEP {firstStep}
        </text>
        <text
          x={w - padR}
          y={h - 2}
          textAnchor="end"
          fontSize="8"
          fontFamily="JetBrains Mono, monospace"
          fill={labelFill}
        >
          STEP {lastStep}
        </text>
      </svg>
    </div>
  );
}
