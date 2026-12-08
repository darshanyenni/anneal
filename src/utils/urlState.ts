import type {
  ChaosTool,
  DisruptionEvent,
  OptimizationDomain,
} from '@/types/simulation';

export interface ShareableUrlState {
  domain: OptimizationDomain;
  scenarioId: string;
  nodeScale: number;
  assetCount: number;
  gamma: number;
  temperature: number;
  trotterSlices: 4 | 8 | 16;
  phaseCurtain: number;
  disruptions: DisruptionEvent[];
}

const VALID_DOMAINS = new Set<OptimizationDomain>([
  'routing',
  'warehouse',
  'scheduling',
]);

const VALID_CHAOS = new Set<ChaosTool>([
  'flood_corridor',
  'hub_outage',
  'demand_spike',
  'dock_strike',
]);

export function serializeStateToUrl(state: ShareableUrlState): string {
  const params = new URLSearchParams();
  params.set('d', state.domain);
  params.set('s', state.scenarioId);
  params.set('n', String(state.nodeScale));
  params.set('a', String(state.assetCount));
  params.set('g', state.gamma.toFixed(2));
  params.set('t', state.temperature.toFixed(2));
  params.set('m', String(state.trotterSlices));
  params.set('c', String(Math.round(state.phaseCurtain)));

  if (state.disruptions.length > 0) {
    const compact = state.disruptions.map((d) => ({
      t: d.type,
      x: Number(d.x.toFixed(3)),
      y: Number(d.y.toFixed(3)),
      l: d.label,
    }));
    params.set('z', JSON.stringify(compact));
  }

  const nextUrl = `${window.location.pathname}?${params.toString()}${window.location.hash}`;
  window.history.replaceState(null, '', nextUrl);
  return window.location.href;
}

export function parseStateFromUrl(): Partial<ShareableUrlState> | null {
  const search = window.location.search;
  if (!search || search.length < 2) return null;
  const params = new URLSearchParams(search);
  if (!params.has('d') && !params.has('s')) return null;

  const out: Partial<ShareableUrlState> = {};

  const d = params.get('d') as OptimizationDomain | null;
  if (d && VALID_DOMAINS.has(d)) out.domain = d;

  const s = params.get('s');
  if (s) out.scenarioId = s;

  const n = Number(params.get('n'));
  if (Number.isFinite(n) && n >= 50 && n <= 500) out.nodeScale = Math.round(n);

  const a = Number(params.get('a'));
  if (Number.isFinite(a) && a >= 4 && a <= 32) out.assetCount = Math.round(a);

  const g = Number(params.get('g'));
  if (Number.isFinite(g) && g >= 0 && g <= 4) out.gamma = g;

  const t = Number(params.get('t'));
  if (Number.isFinite(t) && t >= 0.01 && t <= 2) out.temperature = t;

  const m = Number(params.get('m'));
  if (m === 4 || m === 8 || m === 16) out.trotterSlices = m;

  const c = Number(params.get('c'));
  if (Number.isFinite(c) && c >= 5 && c <= 95) out.phaseCurtain = c;

  const zRaw = params.get('z');
  if (zRaw) {
    try {
      const parsed = JSON.parse(zRaw) as Array<{
        t: ChaosTool;
        x: number;
        y: number;
        l?: string;
      }>;
      if (Array.isArray(parsed)) {
        out.disruptions = parsed
          .filter((item) => VALID_CHAOS.has(item.t) && Number.isFinite(item.x) && Number.isFinite(item.y))
          .map((item, idx) => ({
            id: `${item.t}-url-${idx}-${Date.now()}`,
            type: item.t,
            x: item.x,
            y: item.y,
            radius: item.t === 'hub_outage' ? 0.07 : 0.11,
            label: item.l ?? item.t.toUpperCase(),
            timestamp: Date.now(),
          }));
      }
    } catch {
      // Ignore malformed URL disruption payload
    }
  }

  return out;
}
