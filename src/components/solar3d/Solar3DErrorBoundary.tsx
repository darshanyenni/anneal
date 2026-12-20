import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';

export function isSolarWebGLAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (c.getContext('webgl2') || c.getContext('webgl'))
    );
  } catch {
    return false;
  }
}

interface SolarFallbackProps {
  onSelectRoute: () => void;
  onSelectHub: () => void;
  onSelectDock: () => void;
  onSimulate: () => void;
  reason?: string;
}

export function Solar2DFallback({
  onSelectRoute,
  onSelectHub,
  onSelectDock,
  onSimulate,
  reason,
}: SolarFallbackProps) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#01030A] text-slate-200 p-6 gap-6">
      <div className="inline-flex items-center gap-2 rounded-md border border-amber-400/40 bg-amber-500/12 px-3 py-1.5 font-mono text-[11px] text-amber-200">
        <AlertTriangle className="h-3.5 w-3.5" />
        <span>{reason ?? 'WebGL unavailable — displaying 2D orbital schematic fallback'}</span>
      </div>
      <div className="relative w-[320px] h-[320px] sm:w-[420px] sm:h-[420px] flex items-center justify-center">
        <div className="absolute inset-0 rounded-full border border-slate-600/40" />
        <div className="absolute inset-10 rounded-full border border-slate-600/50" />
        <button
          type="button"
          onClick={onSimulate}
          className="h-24 w-24 rounded-full bg-gradient-to-br from-amber-200 via-amber-500 to-orange-700 font-display font-bold text-white shadow-[0_0_40px_rgba(251,191,36,0.5)] cursor-pointer"
        >
          NEXUS
        </button>
        <button
          type="button"
          onClick={onSelectRoute}
          className="absolute top-6 left-1/2 -translate-x-1/2 rounded-full border border-sky-400/60 bg-sky-900/80 px-3 py-1 font-mono text-[11px] text-sky-200 cursor-pointer"
        >
          Route Planner
        </button>
        <button
          type="button"
          onClick={onSelectHub}
          className="absolute bottom-14 left-4 rounded-full border border-violet-400/60 bg-violet-900/80 px-3 py-1 font-mono text-[11px] text-violet-200 cursor-pointer"
        >
          Hub Lattice
        </button>
        <button
          type="button"
          onClick={onSelectDock}
          className="absolute bottom-14 right-4 rounded-full border border-emerald-400/60 bg-emerald-900/80 px-3 py-1 font-mono text-[11px] text-emerald-200 cursor-pointer"
        >
          Dock Schedule
        </button>
      </div>
    </div>
  );
}

interface EBProps {
  children: ReactNode;
  fallback: ReactNode;
}

interface EBState {
  hasError: boolean;
}

export class Solar3DErrorBoundary extends Component<EBProps, EBState> {
  state: EBState = { hasError: false };

  static getDerivedStateFromError(): EBState {
    return { hasError: true };
  }

  componentDidCatch(_err: Error, _info: ErrorInfo) {
    // Graceful fallback handled by render()
  }

  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}
