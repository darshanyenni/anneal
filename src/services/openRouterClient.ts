import {
  auditQuboOffline,
  compileScenarioOffline,
} from '@/services/offlineArchitect';
import {
  getTierChains,
  recordRouterTelemetry,
  resolveOpenRouterKey,
  type CompiledDisruptionSpec,
  type CompiledScenarioSpec,
  type QuboAuditReport,
  type RouterResponse,
  type RouterTelemetry,
} from '@/services/routingConfig';
import type {
  AnnealingParams,
  ChaosTool,
  OptimizationDomain,
  WorkerSnapshot,
} from '@/types/simulation';

const OPENROUTER_ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';

const VALID_DOMAINS = new Set<OptimizationDomain>([
  'routing',
  'warehouse',
  'scheduling',
]);
const VALID_SCENARIOS = new Set([
  'deccan-monsoon',
  'rotterdam-ruhr',
  'tokyo-micro',
  'pacific-med-air',
]);
const VALID_CHAOS = new Set<ChaosTool>([
  'flood_corridor',
  'hub_outage',
  'demand_spike',
  'dock_strike',
]);

function clamp(v: number, min: number, max: number): number {
  return Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : min;
}

function snapTrotter(v: number): 4 | 8 | 16 {
  if (v >= 12) return 16;
  if (v >= 6) return 8;
  return 4;
}

function stripAndParseJson(raw: string): unknown {
  let cleaned = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }
  return JSON.parse(cleaned);
}

function sanitizeCompiledSpec(raw: unknown): CompiledScenarioSpec {
  const obj = (raw ?? {}) as Record<string, unknown>;
  const domain = VALID_DOMAINS.has(obj.domain as OptimizationDomain)
    ? (obj.domain as OptimizationDomain)
    : 'routing';
  const scenarioId = VALID_SCENARIOS.has(String(obj.scenarioId))
    ? String(obj.scenarioId)
    : 'deccan-monsoon';
  const nodeScale = Math.round(clamp(Number(obj.nodeScale ?? 180), 50, 500));
  const assetCount = Math.round(clamp(Number(obj.assetCount ?? 14), 4, 32));
  const gamma = Number(clamp(Number(obj.gamma ?? 2.4), 0, 4).toFixed(2));
  const temperature = Number(clamp(Number(obj.temperature ?? 0.45), 0.01, 2).toFixed(2));
  const trotterSlices = snapTrotter(Number(obj.trotterSlices ?? 8));

  const rawDisruptions = Array.isArray(obj.disruptions) ? obj.disruptions : [];
  const disruptions: CompiledDisruptionSpec[] = rawDisruptions
    .slice(0, 4)
    .map((d, idx) => {
      const item = (d ?? {}) as Record<string, unknown>;
      const type = VALID_CHAOS.has(item.type as ChaosTool)
        ? (item.type as ChaosTool)
        : 'flood_corridor';
      return {
        type,
        x: Number(clamp(Number(item.x ?? 0.45), 0.1, 0.9).toFixed(2)),
        y: Number(clamp(Number(item.y ?? 0.5), 0.1, 0.9).toFixed(2)),
        label: String(item.label ?? `${type.toUpperCase()} #${idx + 1}`).slice(0, 24),
      };
    });

  return {
    domain,
    scenarioId,
    nodeScale,
    assetCount,
    gamma,
    temperature,
    trotterSlices,
    disruptions,
    rationale: String(obj.rationale ?? 'Compiled via OpenRouter Tier-1 synthesis.'),
  };
}

function sanitizeQuboAudit(raw: unknown, fallbackParams: AnnealingParams): QuboAuditReport {
  const obj = (raw ?? {}) as Record<string, unknown>;
  const rec = (obj.recommendedParams ?? {}) as Record<string, unknown>;
  const diagnosis = Array.isArray(obj.diagnosis)
    ? obj.diagnosis.map((x) => String(x)).slice(0, 4)
    : ['Hamiltonian energy landscape evaluated.'];

  return {
    diagnosis: diagnosis.length > 0 ? diagnosis : ['Hamiltonian energy landscape evaluated.'],
    hamiltonianNotes: String(
      obj.hamiltonianNotes ?? 'H = H_obj + λ₁H_cap + λ₂H_chaos'
    ),
    recommendedParams: {
      gamma: Number(clamp(Number(rec.gamma ?? fallbackParams.gamma), 0, 4).toFixed(2)),
      temperature: Number(
        clamp(Number(rec.temperature ?? fallbackParams.temperature), 0.01, 2).toFixed(2)
      ),
      trotterSlices: snapTrotter(Number(rec.trotterSlices ?? fallbackParams.trotterSlices)),
    },
  };
}

async function callOpenRouterChain<T>(opts: {
  task: 'SCENARIO_COMPILE' | 'QUBO_AUDIT';
  tier: 'TIER-1' | 'TIER-2';
  models: string[];
  timeoutMs: number;
  systemPrompt: string;
  userPrompt: string;
  parseAndValidate: (parsed: unknown) => T;
  offlineFallback: () => T;
  onAttempt?: (model: string) => void;
}): Promise<RouterResponse<T>> {
  const startMs = performance.now();
  const apiKey = resolveOpenRouterKey();

  if (!apiKey) {
    const data = opts.offlineFallback();
    const telemetry: RouterTelemetry = {
      id: `rt-${Date.now()}`,
      timestamp: Date.now(),
      task: opts.task,
      tier: 'LOCAL',
      resolvedModel: 'deterministic-local',
      attemptedModels: ['deterministic-local'],
      fallbackCount: 0,
      latencyMs: Math.max(1, Math.round(performance.now() - startMs)),
      estimatedCostLabel: '$0.00 (LOCAL)',
    };
    recordRouterTelemetry(telemetry);
    return { data, telemetry };
  }

  const attemptedModels: string[] = [];

  for (let i = 0; i < opts.models.length; i++) {
    const model = opts.models[i];
    attemptedModels.push(model);
    opts.onAttempt?.(model);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs);

    try {
      const res = await fetch(OPENROUTER_ENDPOINT, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'HTTP-Referer': typeof window !== 'undefined' ? window.location.origin : 'https://anneal.local',
          'X-Title': 'ANNEAL Logistics Simulator',
        },
        body: JSON.stringify({
          model,
          temperature: 0.15,
          messages: [
            { role: 'system', content: opts.systemPrompt },
            { role: 'user', content: opts.userPrompt },
          ],
        }),
      });
      clearTimeout(timer);

      if (!res.ok) {
        continue;
      }

      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const content = json.choices?.[0]?.message?.content;
      if (!content) continue;

      const parsed = stripAndParseJson(content);
      const data = opts.parseAndValidate(parsed);
      const isFree = model.endsWith(':free') || model === 'openrouter/free';

      const telemetry: RouterTelemetry = {
        id: `rt-${Date.now()}`,
        timestamp: Date.now(),
        task: opts.task,
        tier: opts.tier,
        resolvedModel: model,
        attemptedModels,
        fallbackCount: i,
        latencyMs: Math.max(1, Math.round(performance.now() - startMs)),
        promptTokens: json.usage?.prompt_tokens,
        completionTokens: json.usage?.completion_tokens,
        estimatedCostLabel: isFree ? '$0.00 (FREE)' : 'METERED',
      };
      recordRouterTelemetry(telemetry);
      return { data, telemetry };
    } catch {
      clearTimeout(timer);
      // Fall through to next model in chain
    }
  }

  // All remote models failed -> graceful local fallback
  const data = opts.offlineFallback();
  const telemetry: RouterTelemetry = {
    id: `rt-${Date.now()}`,
    timestamp: Date.now(),
    task: opts.task,
    tier: 'LOCAL',
    resolvedModel: 'deterministic-local (fallback)',
    attemptedModels,
    fallbackCount: attemptedModels.length,
    latencyMs: Math.max(1, Math.round(performance.now() - startMs)),
    estimatedCostLabel: '$0.00 (LOCAL)',
  };
  recordRouterTelemetry(telemetry);
  return { data, telemetry };
}

export async function compileScenarioWithRouter(
  prompt: string,
  onAttempt?: (model: string) => void
): Promise<RouterResponse<CompiledScenarioSpec>> {
  const { tier1 } = getTierChains();
  return callOpenRouterChain<CompiledScenarioSpec>({
    task: 'SCENARIO_COMPILE',
    tier: 'TIER-1',
    models: tier1,
    timeoutMs: 15000,
    systemPrompt: `You are ANNEAL's Tier-1 Topology Compiler. Return ONLY valid JSON (no markdown) matching:
{
  "domain": "routing" | "warehouse" | "scheduling",
  "scenarioId": "deccan-monsoon" | "rotterdam-ruhr" | "tokyo-micro" | "pacific-med-air",
  "nodeScale": 50..500,
  "assetCount": 4..32,
  "gamma": 0..4,
  "temperature": 0.01..2,
  "trotterSlices": 4 | 8 | 16,
  "disruptions": [{"type": "flood_corridor" | "hub_outage" | "demand_spike" | "dock_strike", "x": 0.1..0.9, "y": 0.1..0.9, "label": "short tag"}],
  "rationale": "one sentence"
}`,
    userPrompt: prompt,
    parseAndValidate: sanitizeCompiledSpec,
    offlineFallback: () => compileScenarioOffline(prompt),
    onAttempt,
  });
}

export async function auditQuboWithRouter(
  snapshot: WorkerSnapshot | null,
  params: AnnealingParams,
  onAttempt?: (model: string) => void
): Promise<RouterResponse<QuboAuditReport>> {
  const { tier2 } = getTierChains();
  const telemetrySummary = snapshot
    ? {
        domain: snapshot.domain,
        scenarioId: snapshot.scenarioId,
        nodes: snapshot.nodeCount,
        classicalEnergy: Number(snapshot.classicalEnergy.toFixed(1)),
        quantumEnergy: Number(snapshot.quantumEnergy.toFixed(1)),
        energyReductionPct: Number(snapshot.energyReductionPct.toFixed(1)),
        trotterSpread: Number(snapshot.trotterSpread.toFixed(2)),
        disruptions: snapshot.graph.disruptions.length,
        metrics: snapshot.metrics.quantum,
        currentParams: params,
      }
    : { currentParams: params };

  return callOpenRouterChain<QuboAuditReport>({
    task: 'QUBO_AUDIT',
    tier: 'TIER-2',
    models: tier2,
    timeoutMs: 25000,
    systemPrompt: `You are ANNEAL's Tier-2 QUBO Hamiltonian Auditor. Return ONLY valid JSON (no markdown) matching:
{
  "diagnosis": ["bullet 1 referencing exact metrics", "bullet 2"],
  "hamiltonianNotes": "concise QUBO penalty observation",
  "recommendedParams": { "gamma": 0..4, "temperature": 0.01..2, "trotterSlices": 4 | 8 | 16 }
}`,
    userPrompt: `Audit this live Ising simulation state:\n${JSON.stringify(telemetrySummary)}`,
    parseAndValidate: (parsed) => sanitizeQuboAudit(parsed, params),
    offlineFallback: () => auditQuboOffline(snapshot, params),
    onAttempt,
  });
}
