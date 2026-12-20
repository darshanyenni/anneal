import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import {
  HUB_STATUS_META,
  type EnterpriseFreightLane,
  type EnterpriseHubRecord,
} from '@/components/hub3d/hubNetworkData';

export function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    );
  } catch {
    return false;
  }
}

interface FallbackProps {
  hubs: EnterpriseHubRecord[];
  lanes: EnterpriseFreightLane[];
  selectedHubId: number | null;
  onSelectHub: (id: number) => void;
  reason?: string;
}

export function Hub2DFallbackSchematic({
  hubs,
  lanes,
  selectedHubId,
  onSelectHub,
  reason,
}: FallbackProps) {
  return (
    <div className="relative flex-1 min-h-0 flex flex-col bg-[#060D1C] p-4 overflow-hidden">
      <div className="mb-2 inline-flex w-fit items-center gap-2 rounded-md border border-[#F59E0B]/40 bg-[#F59E0B]/12 px-2.5 py-1 font-mono text-[10.5px] text-[#FBBF24]">
        <AlertTriangle className="h-3.5 w-3.5" />
        <span>{reason ?? 'WebGL unavailable — displaying 2D schematic fallback'}</span>
      </div>
      <div className="relative flex-1 rounded-xl border border-slate-700/50 bg-[#0B1528]/70 overflow-hidden">
        <svg viewBox="0 0 100 100" className="w-full h-full">
          {lanes.map((lane) => {
            const a = hubs.find((h) => h.id === lane.fromId);
            const b = hubs.find((h) => h.id === lane.toId);
            if (!a || !b) return null;
            return (
              <line
                key={lane.id}
                x1={Math.min(92, Math.max(8, a.x * 100))}
                y1={Math.min(92, Math.max(8, a.y * 100))}
                x2={Math.min(92, Math.max(8, b.x * 100))}
                y2={Math.min(92, Math.max(8, b.y * 100))}
                stroke={
                  lane.status === 'congested'
                    ? '#EF4444'
                    : lane.status === 'inactive'
                      ? '#475569'
                      : '#38BDF8'
                }
                strokeWidth="0.45"
                strokeDasharray={lane.status === 'inactive' ? '1.5 1.5' : undefined}
                strokeOpacity={lane.status === 'inactive' ? 0.35 : 0.7}
              />
            );
          })}
          {hubs.map((h) => {
            const meta = HUB_STATUS_META[h.status];
            const selected = h.id === selectedHubId;
            return (
              <g
                key={h.id}
                onClick={() => onSelectHub(h.id)}
                className="cursor-pointer"
              >
                <circle
                  cx={Math.min(92, Math.max(8, h.x * 100))}
                  cy={Math.min(92, Math.max(8, h.y * 100))}
                  r={selected ? 2.8 : 2}
                  fill={meta.hex}
                  stroke={selected ? '#F8FAFC' : '#0F172A'}
                  strokeWidth={selected ? 0.7 : 0.4}
                />
                <text
                  x={Math.min(92, Math.max(8, h.x * 100))}
                  y={Math.min(92, Math.max(8, h.y * 100)) - 2.9}
                  textAnchor="middle"
                  fill="#E2E8F0"
                  fontSize="2.2"
                  fontFamily="monospace"
                >
                  {h.code}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class Hub3DErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_err: Error, _info: ErrorInfo) {
    // Gracefully fallback to 2D schematic
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}
