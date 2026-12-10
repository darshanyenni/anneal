import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  Cpu,
  KeyRound,
  Play,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { annealWorkerClient } from '@/engine/workerClient';
import {
  auditQuboWithRouter,
  compileScenarioWithRouter,
} from '@/services/openRouterClient';
import {
  clearSessionOpenRouterKey,
  getRouterLedger,
  getTierChains,
  resetTierDefaults,
  resolveOpenRouterKey,
  saveSessionOpenRouterKey,
  setTierPrimaryModels,
  subscribeRouterConfig,
  subscribeRouterLedger,
  type CompiledScenarioSpec,
  type QuboAuditReport,
  type RouterResponse,
  type RouterTelemetry,
} from '@/services/routingConfig';
import { ANNEAL_SPRING, DEMO_SCENARIOS, useSimulationStore } from '@/store/useSimulationStore';
import type { DisruptionEvent, WorkerSnapshot } from '@/types/simulation';
import { cn } from '@/lib/utils';

type ArchitectTab = 'compile' | 'audit' | 'router';

const STRESS_PROMPTS = [
  'Monsoon flood cuts central Deccan arterial spine — 320 nodes + 3x urban demand surge',
  'Rebalance 400 Tokyo micro-fulfillment nodes after 2 central hub outages',
  'Rotterdam port dock strike during peak morning waves across 14 docks',
  'Pacific island emergency med-airlift, 160 high-urgency nodes, deep tunneling',
] as const;

export function HamiltonianArchitectDrawer() {
  const {
    aiModalOpen,
    setAiModalOpen,
    params,
    domain,
    disruptions,
    updateParams,
    igniteAnneal,
    setScenario,
    setDomain,
  } = useSimulationStore();

  const [tab, setTab] = useState<ArchitectTab>('compile');
  const [hasKey, setHasKey] = useState<boolean>(() => Boolean(resolveOpenRouterKey()));

  // Tab 1: Compile
  const [prompt, setPrompt] = useState<string>(STRESS_PROMPTS[0]);
  const [compiling, setCompiling] = useState(false);
  const [attemptLabel, setAttemptLabel] = useState<string>('');
  const [compileResult, setCompileResult] =
    useState<RouterResponse<CompiledScenarioSpec> | null>(null);

  // Tab 2: QUBO Audit
  const [snapshot, setSnapshot] = useState<WorkerSnapshot | null>(() =>
    annealWorkerClient.getLatestSnapshot()
  );
  const [auditing, setAuditing] = useState(false);
  const [auditAttemptLabel, setAuditAttemptLabel] = useState<string>('');
  const [auditResult, setAuditResult] =
    useState<RouterResponse<QuboAuditReport> | null>(null);

  // Tab 3: Router
  const [keyInput, setKeyInput] = useState<string>(() => resolveOpenRouterKey() ?? '');
  const [tier1Input, setTier1Input] = useState<string>(() => getTierChains().tier1[0]);
  const [tier2Input, setTier2Input] = useState<string>(() => getTierChains().tier2[0]);
  const [ledger, setLedger] = useState<RouterTelemetry[]>(() => getRouterLedger());
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    const unsubSnap = annealWorkerClient.subscribe((s) => setSnapshot(s));
    const unsubLedger = subscribeRouterLedger(() => setLedger(getRouterLedger()));
    const unsubCfg = subscribeRouterConfig(() => {
      setHasKey(Boolean(resolveOpenRouterKey()));
      const chains = getTierChains();
      setTier1Input(chains.tier1[0]);
      setTier2Input(chains.tier2[0]);
    });
    return () => {
      unsubSnap();
      unsubLedger();
      unsubCfg();
    };
  }, []);

  const handleCompile = async () => {
    if (!prompt.trim() || compiling) return;
    setCompiling(true);
    setAttemptLabel('INITIALIZING...');
    try {
      const res = await compileScenarioWithRouter(prompt, (model) =>
        setAttemptLabel(`TIER-1 · ${model}`)
      );
      setCompileResult(res);
    } finally {
      setCompiling(false);
      setAttemptLabel('');
    }
  };

  const handleApplyAndIgnite = () => {
    if (!compileResult) return;
    const spec = compileResult.data;
    const foundScenario = DEMO_SCENARIOS.find((s) => s.id === spec.scenarioId);
    if (foundScenario) {
      setScenario(foundScenario.id);
    }
    setDomain(spec.domain);

    const nextDisruptions: DisruptionEvent[] = spec.disruptions.map((d, idx) => ({
      id: `${d.type}-ai-${idx}-${Date.now()}`,
      type: d.type,
      x: d.x,
      y: d.y,
      radius: d.type === 'hub_outage' ? 0.07 : 0.11,
      label: d.label,
      timestamp: Date.now(),
    }));

    const nextParams = {
      ...useSimulationStore.getState().params,
      nodeScale: spec.nodeScale,
      assetCount: spec.assetCount,
      gamma: spec.gamma,
      temperature: spec.temperature,
      trotterSlices: spec.trotterSlices,
    };

    useSimulationStore.setState({
      domain: spec.domain,
      params: nextParams,
      disruptions: nextDisruptions,
      armedChaosTool: null,
    });

    annealWorkerClient.initScenario(
      spec.domain,
      spec.scenarioId,
      nextParams,
      nextDisruptions
    );
    setTimeout(() => {
      igniteAnneal();
    }, 50);
  };

  const handleEscalateAudit = async () => {
    if (auditing) return;
    setAuditing(true);
    setAuditAttemptLabel('ESCALATING TO TIER-2...');
    try {
      const latestSnap = annealWorkerClient.getLatestSnapshot();
      const res = await auditQuboWithRouter(latestSnap, params, (model) =>
        setAuditAttemptLabel(`TIER-2 · ${model}`)
      );
      setAuditResult(res);
    } finally {
      setAuditing(false);
      setAuditAttemptLabel('');
    }
  };

  const handleApplyPatchAndReanneal = () => {
    if (!auditResult) return;
    const rec = auditResult.data.recommendedParams;
    updateParams({
      gamma: rec.gamma,
      temperature: rec.temperature,
      trotterSlices: rec.trotterSlices,
    });
    igniteAnneal();
  };

  const handleSaveKey = () => {
    saveSessionOpenRouterKey(keyInput);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1500);
  };

  const handleClearKey = () => {
    setKeyInput('');
    clearSessionOpenRouterKey();
  };

  return (
    <AnimatePresence>
      {aiModalOpen && (
        <motion.aside
          initial={{ x: 440 }}
          animate={{ x: 0 }}
          exit={{ x: 440 }}
          transition={ANNEAL_SPRING}
          aria-label="Hamiltonian Architect Drawer"
          className="fixed top-[52px] right-0 bottom-0 w-[430px] max-w-[100vw] border-l border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-xl shadow-2xl z-50 flex flex-col select-none"
        >
          {/* Drawer Header */}
          <div className="px-3.5 py-2.5 border-b border-[var(--border-hairline)] flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Cpu className="h-3.5 w-3.5 text-[var(--accent-quantum)] shrink-0" />
              <h2 className="font-display text-[13px] font-bold tracking-[-0.03em] text-[var(--ink-primary)] whitespace-nowrap">
                HAMILTONIAN ARCHITECT
              </h2>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setTab('router')}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2 py-0.5 font-mono text-[9px] font-semibold text-[var(--ink-secondary)] hover:border-[var(--ink-muted)] cursor-pointer whitespace-nowrap"
              >
                <span
                  className={cn(
                    'h-1.5 w-1.5 rounded-full',
                    hasKey ? 'bg-[var(--accent-quantum)]' : 'bg-[var(--ink-secondary)]'
                  )}
                />
                <span>
                  {hasKey ? 'OPENROUTER READY' : 'ZERO-KEY · LOCAL'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setAiModalOpen(false)}
                aria-label="Close Hamiltonian Architect"
                className="inline-flex h-6 w-6 items-center justify-center rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Segmented Sub-Tabs */}
          <div className="px-4 py-2 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
            <div className="grid grid-cols-3 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] p-0.5">
              {(
                [
                  { id: 'compile', label: '01 COMPILE' },
                  { id: 'audit', label: '02 QUBO AUDIT' },
                  { id: 'router', label: '03 ROUTER' },
                ] as const
              ).map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={cn(
                      'relative z-10 py-1 font-mono text-[10px] font-semibold transition-colors cursor-pointer',
                      active
                        ? 'text-[var(--ink-primary)]'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="architect-subtab-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 -z-10 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-xs"
                      />
                    )}
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tab Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {tab === 'compile' && (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-semibold tracking-[0.06em] text-[var(--ink-secondary)] uppercase">
                    Topology &amp; Chaos Compiler
                  </span>
                  <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--accent-quantum)] font-semibold">
                    TIER-1 · FAST/FREE
                  </span>
                </div>

                <textarea
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  rows={3}
                  placeholder="Describe a logistics crisis or network topology to compile into a live simulation..."
                  className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 font-mono text-[11px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-quantum)] select-text"
                />

                {/* 4 One-Click Stress Prompts */}
                <div className="space-y-1.5">
                  <div className="font-mono text-[9px] font-semibold text-[var(--ink-muted)] uppercase">
                    Stress Presets
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {STRESS_PROMPTS.map((sp, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setPrompt(sp)}
                        className="rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 py-1.5 text-left font-mono text-[10px] text-[var(--ink-secondary)] hover:border-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer transition-colors"
                      >
                        {sp}
                      </button>
                    ))}
                  </div>
                </div>

                <Button
                  type="button"
                  onClick={handleCompile}
                  disabled={compiling || !prompt.trim()}
                  className="w-full h-9 gap-1.5 rounded-[4px] bg-[var(--ink-primary)] hover:opacity-90 text-[var(--bg-canvas)] font-mono text-[11px] font-semibold cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{compiling ? attemptLabel : 'COMPILE TOPOLOGY'}</span>
                </Button>

                {compileResult && (
                  <div className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] p-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] font-semibold text-[var(--ink-primary)] uppercase">
                        Compiled Spec Preview
                      </span>
                      <span className="font-tabular text-[10px] text-[var(--accent-quantum)] font-semibold uppercase">
                        {compileResult.data.domain}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 font-tabular text-[10px]">
                      <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1">
                        <span className="text-[var(--ink-muted)]">GEO: </span>
                        <span className="font-semibold">{compileResult.data.scenarioId}</span>
                      </div>
                      <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1">
                        <span className="text-[var(--ink-muted)]">SCALE: </span>
                        <span className="font-semibold">
                          {compileResult.data.nodeScale}N × {compileResult.data.assetCount}
                        </span>
                      </div>
                      <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1">
                        <span className="text-[var(--ink-muted)]">PHYSICS: </span>
                        <span className="font-semibold">
                          Γ={compileResult.data.gamma} T={compileResult.data.temperature} M=
                          {compileResult.data.trotterSlices}
                        </span>
                      </div>
                      <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1">
                        <span className="text-[var(--ink-muted)]">CHAOS: </span>
                        <span className="font-semibold text-[var(--accent-classical)]">
                          {compileResult.data.disruptions.length} zone(s)
                        </span>
                      </div>
                    </div>

                    <div className="font-mono text-[10px] text-[var(--ink-secondary)] leading-relaxed">
                      {compileResult.data.rationale}
                    </div>

                    {compileResult.data.disruptions.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {compileResult.data.disruptions.map((d, idx) => (
                          <span
                            key={idx}
                            className="rounded border border-[var(--accent-classical)]/40 bg-[#FF3B00]/10 px-1.5 py-0.5 font-tabular text-[9px] text-[var(--accent-classical)]"
                          >
                            {d.label} ({d.x.toFixed(2)}, {d.y.toFixed(2)})
                          </span>
                        ))}
                      </div>
                    )}

                    <Button
                      type="button"
                      onClick={handleApplyAndIgnite}
                      className="w-full h-9 gap-1.5 rounded-[4px] bg-[var(--accent-quantum)] hover:opacity-90 text-white font-mono text-[11px] font-semibold cursor-pointer"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>APPLY &amp; IGNITE ANNEAL</span>
                    </Button>

                    <div className="font-tabular text-[9px] text-[var(--ink-muted)] text-center">
                      [{compileResult.telemetry.tier} · {compileResult.telemetry.resolvedModel} ·{' '}
                      {compileResult.telemetry.latencyMs}ms ·{' '}
                      {compileResult.telemetry.estimatedCostLabel}]
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === 'audit' && (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-semibold tracking-[0.06em] text-[var(--ink-secondary)] uppercase">
                    Live Hamiltonian Audit
                  </span>
                  <span className="rounded border border-[var(--accent-bifurcation)]/40 bg-[#7C3AED]/10 px-1.5 py-0.5 font-mono text-[9px] text-[var(--accent-bifurcation)] font-semibold">
                    TIER-2 · ESCALATED
                  </span>
                </div>

                {/* Live Telemetry Header */}
                <div className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] p-2.5 grid grid-cols-3 gap-2 font-tabular text-[10px]">
                  <div>
                    <div className="text-[var(--ink-muted)] text-[8px] uppercase">Domain</div>
                    <div className="font-semibold uppercase">{domain}</div>
                  </div>
                  <div>
                    <div className="text-[var(--ink-muted)] text-[8px] uppercase">Nodes / Chaos</div>
                    <div className="font-semibold">
                      {params.nodeScale}N / {disruptions.length}
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--ink-muted)] text-[8px] uppercase">Gain</div>
                    <div className="font-semibold text-[var(--accent-ground)]">
                      {snapshot ? `${snapshot.energyReductionPct.toFixed(1)}%` : '—'}
                    </div>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  onClick={handleEscalateAudit}
                  disabled={auditing}
                  className="w-full h-9 gap-1.5 rounded-[4px] border-[var(--accent-bifurcation)] bg-[#7C3AED]/8 hover:bg-[#7C3AED]/14 text-[var(--accent-bifurcation)] font-mono text-[11px] font-semibold cursor-pointer"
                >
                  <Cpu className="h-3.5 w-3.5" />
                  <span>{auditing ? auditAttemptLabel : 'ESCALATE TO TIER-2 QUBO AUDIT'}</span>
                </Button>

                {auditResult && (
                  <div className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] p-3 space-y-3">
                    <div className="space-y-1.5">
                      <div className="font-mono text-[9px] font-semibold text-[var(--ink-secondary)] uppercase">
                        Energy Landscape Diagnosis
                      </div>
                      <ul className="space-y-1 font-mono text-[10px] text-[var(--ink-primary)] list-disc pl-4">
                        {auditResult.data.diagnosis.map((line, idx) => (
                          <li key={idx} className="leading-relaxed">
                            {line}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <Separator className="bg-[var(--border-hairline)]" />

                    <div className="space-y-1">
                      <div className="font-mono text-[9px] font-semibold text-[var(--ink-secondary)] uppercase">
                        Hamiltonian Formulation Notes
                      </div>
                      <div className="font-mono text-[10px] text-[var(--ink-secondary)] leading-relaxed">
                        {auditResult.data.hamiltonianNotes}
                      </div>
                    </div>

                    <Separator className="bg-[var(--border-hairline)]" />

                    {/* Recommended Physics Patch Table */}
                    <div className="space-y-2">
                      <div className="font-mono text-[9px] font-semibold text-[var(--ink-secondary)] uppercase">
                        Recommended Physics Patch
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 font-tabular text-[10px]">
                        {[
                          {
                            label: 'Γ',
                            cur: params.gamma.toFixed(2),
                            rec: auditResult.data.recommendedParams.gamma.toFixed(2),
                          },
                          {
                            label: 'T',
                            cur: params.temperature.toFixed(2),
                            rec: auditResult.data.recommendedParams.temperature.toFixed(2),
                          },
                          {
                            label: 'M',
                            cur: String(params.trotterSlices),
                            rec: String(auditResult.data.recommendedParams.trotterSlices),
                          },
                        ].map((row) => (
                          <div
                            key={row.label}
                            className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1.5 flex items-center justify-between"
                          >
                            <span className="text-[var(--ink-muted)]">{row.label}</span>
                            <span className="flex items-center gap-0.5 font-semibold">
                              <span>{row.cur}</span>
                              <ArrowRight className="h-2.5 w-2.5 text-[var(--accent-quantum)]" />
                              <span className="text-[var(--accent-quantum)]">{row.rec}</span>
                            </span>
                          </div>
                        ))}
                      </div>

                      <Button
                        type="button"
                        onClick={handleApplyPatchAndReanneal}
                        className="w-full h-9 gap-1.5 rounded-[4px] bg-[var(--accent-quantum)] hover:opacity-90 text-white font-mono text-[11px] font-semibold cursor-pointer"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>APPLY PATCH &amp; RE-ANNEAL</span>
                      </Button>
                    </div>

                    <div className="font-tabular text-[9px] text-[var(--ink-muted)] text-center">
                      [{auditResult.telemetry.tier} · {auditResult.telemetry.resolvedModel} ·{' '}
                      {auditResult.telemetry.latencyMs}ms ·{' '}
                      {auditResult.telemetry.fallbackCount} fallback(s) ·{' '}
                      {auditResult.telemetry.estimatedCostLabel}]
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === 'router' && (
              <div className="space-y-4">
                {/* BYOK Session Key */}
                <div className="space-y-2 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] p-3">
                  <div className="flex items-center gap-1.5">
                    <KeyRound className="h-3.5 w-3.5 text-[var(--accent-quantum)]" />
                    <span className="font-mono text-[10px] font-semibold text-[var(--ink-primary)] uppercase">
                      OpenRouter BYOK Key
                    </span>
                  </div>
                  <input
                    type="password"
                    value={keyInput}
                    onChange={(e) => setKeyInput(e.target.value)}
                    placeholder="sk-or-v1-..."
                    className="w-full h-8 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 font-mono text-[11px] text-[var(--ink-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-quantum)] select-text"
                  />
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleSaveKey}
                      className="h-7 flex-1 rounded-[4px] bg-[var(--ink-primary)] hover:opacity-90 text-[var(--bg-canvas)] font-mono text-[10px] font-semibold cursor-pointer"
                    >
                      {savedNotice ? (
                        <span className="inline-flex items-center gap-1">
                          <Check className="h-3 w-3" /> SAVED
                        </span>
                      ) : (
                        'SAVE TO SESSION'
                      )}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleClearKey}
                      className="h-7 rounded-[4px] border-[var(--border-hairline)] bg-[var(--bg-surface)] font-mono text-[10px] cursor-pointer"
                    >
                      CLEAR
                    </Button>
                  </div>
                  <p className="font-mono text-[9px] text-[var(--ink-muted)] leading-relaxed">
                    Stored in sessionStorage only. Sent solely to openrouter.ai. Leave blank for zero-key local mode.
                  </p>
                </div>

                {/* Editable Tier Chains */}
                <div className="space-y-2.5 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-semibold text-[var(--ink-primary)] uppercase">
                      Tier Primary Models
                    </span>
                    <button
                      type="button"
                      onClick={() => resetTierDefaults()}
                      className="inline-flex items-center gap-1 font-mono text-[9px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                    >
                      <RotateCcw className="h-2.5 w-2.5" />
                      <span>RESET DEFAULTS</span>
                    </button>
                  </div>

                  <div className="space-y-1">
                    <label className="font-mono text-[9px] text-[var(--ink-muted)] uppercase">
                      Tier-1 Fast/Free Primary
                    </label>
                    <input
                      type="text"
                      value={tier1Input}
                      onChange={(e) => {
                        setTier1Input(e.target.value);
                        setTierPrimaryModels(e.target.value, tier2Input);
                      }}
                      className="w-full h-7 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono text-[10px] text-[var(--ink-primary)] select-text"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-mono text-[9px] text-[var(--ink-muted)] uppercase">
                      Tier-2 Reasoning Primary
                    </label>
                    <input
                      type="text"
                      value={tier2Input}
                      onChange={(e) => {
                        setTier2Input(e.target.value);
                        setTierPrimaryModels(tier1Input, e.target.value);
                      }}
                      className="w-full h-7 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono text-[10px] text-[var(--ink-primary)] select-text"
                    />
                  </div>
                </div>

                {/* Live Routing Ledger */}
                <div className="space-y-1.5">
                  <span className="font-mono text-[10px] font-semibold text-[var(--ink-secondary)] uppercase">
                    Live Routing Ledger (Last 8)
                  </span>
                  <div className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-recessed)] font-mono text-[8px] font-semibold text-[var(--ink-secondary)] uppercase">
                          <th className="px-2 py-1.5">Task</th>
                          <th className="px-2 py-1.5">Tier</th>
                          <th className="px-2 py-1.5">Model</th>
                          <th className="px-2 py-1.5">FB</th>
                          <th className="px-2 py-1.5">MS</th>
                          <th className="px-2 py-1.5">Cost</th>
                        </tr>
                      </thead>
                      <tbody className="font-tabular text-[9px]">
                        {ledger.length === 0 ? (
                          <tr>
                            <td
                              colSpan={6}
                              className="px-2 py-3 text-center text-[var(--ink-muted)] font-mono"
                            >
                              No routing calls recorded yet.
                            </td>
                          </tr>
                        ) : (
                          ledger.map((row) => (
                            <tr
                              key={row.id}
                              className="border-b last:border-b-0 border-[var(--border-hairline)]"
                            >
                              <td className="px-2 py-1 font-semibold">
                                {row.task === 'SCENARIO_COMPILE' ? 'COMPILE' : 'AUDIT'}
                              </td>
                              <td className="px-2 py-1">{row.tier}</td>
                              <td className="px-2 py-1 max-w-[110px] truncate" title={row.resolvedModel}>
                                {row.resolvedModel}
                              </td>
                              <td className="px-2 py-1">{row.fallbackCount}</td>
                              <td className="px-2 py-1">{row.latencyMs}</td>
                              <td className="px-2 py-1 text-[var(--accent-ground)]">
                                {row.estimatedCostLabel}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
