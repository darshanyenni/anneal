import type { ChaosTool, OptimizationDomain } from '@/types/simulation';

export const TIER1_DEFAULT_CHAIN = [
  'google/gemma-4-26b-a4b-it:free',
  'nvidia/nemotron-3.5-lightning:free',
  'openrouter/free',
] as const;

export const TIER2_DEFAULT_CHAIN = [
  'nvidia/nemotron-3-ultra-550b-a55b:free',
  'deepseek/deepseek-r1-0528',
  'openrouter/free',
] as const;

const SESSION_KEY_STORAGE = 'anneal_or_key';
const TIER1_STORAGE = 'anneal_tier1_primary';
const TIER2_STORAGE = 'anneal_tier2_primary';

export interface CompiledDisruptionSpec {
  type: ChaosTool;
  x: number; // 0.1..0.9
  y: number; // 0.1..0.9
  label: string;
}

export interface CompiledScenarioSpec {
  domain: OptimizationDomain;
  scenarioId: string;
  nodeScale: number; // 50..500
  assetCount: number; // 4..32
  gamma: number; // 0..4
  temperature: number; // 0.01..2
  trotterSlices: 4 | 8 | 16;
  disruptions: CompiledDisruptionSpec[];
  rationale: string;
}

export interface QuboAuditReport {
  diagnosis: string[];
  hamiltonianNotes: string;
  recommendedParams: {
    gamma: number;
    temperature: number;
    trotterSlices: 4 | 8 | 16;
  };
}

export type RouterTaskType = 'SCENARIO_COMPILE' | 'QUBO_AUDIT';
export type RouterTierLabel = 'TIER-1' | 'TIER-2' | 'LOCAL';

export interface RouterTelemetry {
  id: string;
  timestamp: number;
  task: RouterTaskType;
  tier: RouterTierLabel;
  resolvedModel: string;
  attemptedModels: string[];
  fallbackCount: number;
  latencyMs: number;
  promptTokens?: number;
  completionTokens?: number;
  estimatedCostLabel: string;
}

export interface RouterResponse<T> {
  data: T;
  telemetry: RouterTelemetry;
}

export function resolveOpenRouterKey(): string | null {
  try {
    const sessionVal = sessionStorage.getItem(SESSION_KEY_STORAGE)?.trim();
    if (sessionVal) return sessionVal;
  } catch {
    // Ignore storage access errors
  }
  const envVal = (import.meta.env.VITE_OPENROUTER_API_KEY as string | undefined)?.trim();
  return envVal || null;
}

export function saveSessionOpenRouterKey(key: string) {
  try {
    const trimmed = key.trim();
    if (trimmed) {
      sessionStorage.setItem(SESSION_KEY_STORAGE, trimmed);
    } else {
      sessionStorage.removeItem(SESSION_KEY_STORAGE);
    }
  } catch {
    // Ignore
  }
  notifyConfigListeners();
}

export function clearSessionOpenRouterKey() {
  try {
    sessionStorage.removeItem(SESSION_KEY_STORAGE);
  } catch {
    // Ignore
  }
  notifyConfigListeners();
}

export function getTierChains(): { tier1: string[]; tier2: string[] } {
  let t1Primary: string = TIER1_DEFAULT_CHAIN[0];
  let t2Primary: string = TIER2_DEFAULT_CHAIN[0];
  try {
    t1Primary = localStorage.getItem(TIER1_STORAGE)?.trim() || TIER1_DEFAULT_CHAIN[0];
    t2Primary = localStorage.getItem(TIER2_STORAGE)?.trim() || TIER2_DEFAULT_CHAIN[0];
  } catch {
    // Ignore
  }
  const tier1 = [
    t1Primary,
    ...TIER1_DEFAULT_CHAIN.filter((m) => m !== t1Primary),
  ];
  const tier2 = [
    t2Primary,
    ...TIER2_DEFAULT_CHAIN.filter((m) => m !== t2Primary),
  ];
  return { tier1, tier2 };
}

export function setTierPrimaryModels(tier1Model: string, tier2Model: string) {
  try {
    localStorage.setItem(TIER1_STORAGE, tier1Model.trim() || TIER1_DEFAULT_CHAIN[0]);
    localStorage.setItem(TIER2_STORAGE, tier2Model.trim() || TIER2_DEFAULT_CHAIN[0]);
  } catch {
    // Ignore
  }
  notifyConfigListeners();
}

export function resetTierDefaults() {
  try {
    localStorage.removeItem(TIER1_STORAGE);
    localStorage.removeItem(TIER2_STORAGE);
  } catch {
    // Ignore
  }
  notifyConfigListeners();
}

// --- Live Routing Ledger & Config Subscription ---

const ledger: RouterTelemetry[] = [];
const ledgerListeners = new Set<() => void>();
const configListeners = new Set<() => void>();

export function recordRouterTelemetry(entry: RouterTelemetry) {
  ledger.unshift(entry);
  if (ledger.length > 8) ledger.pop();
  for (const fn of ledgerListeners) fn();
}

export function getRouterLedger(): RouterTelemetry[] {
  return ledger.slice();
}

export function subscribeRouterLedger(fn: () => void): () => void {
  ledgerListeners.add(fn);
  return () => ledgerListeners.delete(fn);
}

function notifyConfigListeners() {
  for (const fn of configListeners) fn();
}

export function subscribeRouterConfig(fn: () => void): () => void {
  configListeners.add(fn);
  return () => configListeners.delete(fn);
}
