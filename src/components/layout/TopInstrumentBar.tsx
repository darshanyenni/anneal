import { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  Cpu,
  Download,
  FileSpreadsheet,
  FileJson,
  Link2,
  PanelLeft,
  PanelRight,
} from 'lucide-react';
import SwitchButton from '@/components/kokonutui/switch-button';
import { SlidingDomainTabs } from '@/components/custom/SlidingDomainTabs';
import { Button } from '@/components/ui/button';
import { annealWorkerClient } from '@/engine/workerClient';
import { useTheme } from '@/hooks/useTheme';
import {
  resolveOpenRouterKey,
  subscribeRouterConfig,
} from '@/services/routingConfig';
import { DEMO_SCENARIOS, useSimulationStore } from '@/store/useSimulationStore';
import { exportScenarioCsv, exportScenarioJson } from '@/utils/exportState';
import { serializeStateToUrl } from '@/utils/urlState';
import { cn } from '@/lib/utils';

const STATUS_META = {
  idle: {
    label: 'IDLE',
    dotClass: 'bg-[var(--ink-primary)]',
    pulse: false,
    textClass: 'text-[var(--ink-secondary)]',
  },
  annealing: {
    label: 'ANNEALING',
    dotClass: 'bg-[var(--accent-quantum)]',
    pulse: true,
    textClass: 'text-[var(--accent-quantum)]',
  },
  converged: {
    label: 'GROUND STATE',
    dotClass: 'bg-[var(--accent-ground)]',
    pulse: false,
    textClass: 'text-[var(--accent-ground)]',
  },
  disrupted: {
    label: 'DISRUPTED',
    dotClass: 'bg-[var(--accent-classical)]',
    pulse: true,
    textClass: 'text-[var(--accent-classical)]',
  },
} as const;

export function TopInstrumentBar() {
  const {
    domain,
    setDomain,
    scenario,
    setScenario,
    params,
    phaseCurtain,
    disruptions,
    status,
    leftRailOpen,
    rightRailOpen,
    setLeftRailOpen,
    setRightRailOpen,
    aiModalOpen,
    setAiModalOpen,
    returnToHero,
  } = useSimulationStore();

  const { theme, setTheme } = useTheme();
  const [exportOpen, setExportOpen] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [hasOrKey, setHasOrKey] = useState<boolean>(() =>
    Boolean(resolveOpenRouterKey())
  );

  useEffect(() => {
    return subscribeRouterConfig(() => {
      setHasOrKey(Boolean(resolveOpenRouterKey()));
    });
  }, []);

  const statusMeta = STATUS_META[status];

  const handleCopyLink = async () => {
    const url = serializeStateToUrl({
      domain,
      scenarioId: scenario.id,
      nodeScale: params.nodeScale,
      assetCount: params.assetCount,
      gamma: params.gamma,
      temperature: params.temperature,
      trotterSlices: params.trotterSlices,
      phaseCurtain,
      disruptions,
    });
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Clipboard fallback ignored
    }
    setLinkCopied(true);
    setTimeout(() => {
      setLinkCopied(false);
      setExportOpen(false);
    }, 1400);
  };

  return (
    <>
      <header className="h-[52px] shrink-0 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 sm:px-3 flex items-center justify-between gap-1 sm:gap-2 select-none z-40">
        {/* Left: Brand (returns to Hero) + Rail Toggles */}
        <div className="flex items-center gap-1 sm:gap-2 min-w-0 shrink-0">
          <button
            type="button"
            onClick={() => setLeftRailOpen(!leftRailOpen)}
            title="Toggle Control Rail"
            className="hidden max-[1279px]:inline-flex items-center justify-center h-7 w-7 rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
          >
            <PanelLeft className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={returnToHero}
            title="Return to ANNEAL Overview"
            className="flex items-center gap-2 rounded px-1 py-0.5 hover:bg-[var(--bg-recessed)] transition-colors cursor-pointer"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 20 20"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect
                x="1.5"
                y="1.5"
                width="17"
                height="17"
                rx="2"
                stroke="var(--ink-primary)"
                strokeWidth="1.25"
              />
              <line x1="6.5" y1="1.5" x2="6.5" y2="18.5" stroke="var(--border-hairline)" strokeWidth="1" />
              <line x1="13.5" y1="1.5" x2="13.5" y2="18.5" stroke="var(--border-hairline)" strokeWidth="1" />
              <line x1="1.5" y1="6.5" x2="18.5" y2="6.5" stroke="var(--border-hairline)" strokeWidth="1" />
              <line x1="1.5" y1="13.5" x2="18.5" y2="13.5" stroke="var(--border-hairline)" strokeWidth="1" />
              <circle cx="6.5" cy="6.5" r="1.75" fill="var(--accent-quantum)" />
              <circle cx="13.5" cy="13.5" r="1.75" fill="var(--accent-ground)" />
              <line x1="6.5" y1="6.5" x2="13.5" y2="13.5" stroke="var(--ink-primary)" strokeWidth="1.25" />
            </svg>
            <span className="font-display font-bold text-[13px] sm:text-[15px] tracking-[-0.03em] text-[var(--ink-primary)]">
              ANNEAL
            </span>
            <span className="hidden 2xl:inline-flex items-center rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--ink-secondary)]">
              Q-FIELD v1.0
            </span>
          </button>
        </div>

        {/* Center: 3-Domain Mode Switcher */}
        <div className="hidden md:flex items-center justify-center">
          <SlidingDomainTabs value={domain} onChange={setDomain} />
        </div>

        {/* Right: Status Pill, Demo Scenario Selector, Export/Share, AI Architect, Theme Switch */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* Solver Status Pill */}
          <div className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 py-1">
            <span className="relative flex h-2 w-2">
              {statusMeta.pulse && (
                <span
                  className={cn(
                    'animate-ping absolute inline-flex h-full w-full rounded-full opacity-75',
                    statusMeta.dotClass
                  )}
                />
              )}
              <span
                className={cn(
                  'relative inline-flex rounded-full h-2 w-2',
                  statusMeta.dotClass
                )}
              />
            </span>
            <span
              className={cn(
                'font-mono text-[10px] font-semibold tracking-[0.06em]',
                statusMeta.textClass
              )}
            >
              {statusMeta.label}
            </span>
          </div>

          {/* Demo Scenario Selector */}
          <div className="relative flex items-center">
            <label htmlFor="demo-scenario-select" className="sr-only">
              Demo Scenarios
            </label>
            <select
              id="demo-scenario-select"
              value={scenario.id}
              onChange={(e) => setScenario(e.target.value)}
              className="appearance-none h-7 rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)] pl-1.5 sm:pl-2 pr-5 sm:pr-6 font-mono text-[10px] sm:text-[11px] font-medium text-[var(--ink-primary)] hover:border-[var(--ink-muted)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-quantum)] cursor-pointer max-w-[88px] sm:max-w-[172px] 2xl:max-w-[215px] truncate"
            >
              <optgroup label="DEMO SCENARIOS">
                {DEMO_SCENARIOS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} — {s.nodeCount} nodes
                  </option>
                ))}
              </optgroup>
            </select>
            <ChevronDown className="pointer-events-none absolute right-1.5 h-3.5 w-3.5 text-[var(--ink-secondary)]" />
          </div>

          {/* EXPORT / SHARE Dropdown */}
          <div className="relative">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setExportOpen((o) => !o)}
              className="h-7 gap-1 rounded border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2 font-mono text-[10px] font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-canvas)] cursor-pointer"
            >
              {linkCopied ? (
                <>
                  <Check className="h-3 w-3 text-[var(--accent-ground)]" />
                  <span className="text-[var(--accent-ground)]">LINK COPIED</span>
                </>
              ) : (
                <>
                  <Download className="h-3 w-3 text-[var(--ink-secondary)]" />
                  <span className="hidden lg:inline">EXPORT / SHARE</span>
                </>
              )}
            </Button>

            {exportOpen && (
              <div
                onMouseLeave={() => setExportOpen(false)}
                className="absolute right-0 mt-1.5 w-48 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1 shadow-md z-50"
              >
                <button
                  type="button"
                  onClick={() => {
                    exportScenarioJson(
                      { domain, scenario, params, disruptions },
                      annealWorkerClient.getLatestSnapshot()
                    );
                    setExportOpen(false);
                  }}
                  className="w-full flex items-center gap-2 rounded-[3px] px-2.5 py-1.5 font-mono text-[11px] text-[var(--ink-primary)] hover:bg-[var(--bg-recessed)] cursor-pointer text-left"
                >
                  <FileJson className="h-3.5 w-3.5 text-[var(--accent-quantum)]" />
                  <span>EXPORT JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportScenarioCsv(
                      { domain, scenario, params },
                      annealWorkerClient.getLatestSnapshot()
                    );
                    setExportOpen(false);
                  }}
                  className="w-full flex items-center gap-2 rounded-[3px] px-2.5 py-1.5 font-mono text-[11px] text-[var(--ink-primary)] hover:bg-[var(--bg-recessed)] cursor-pointer text-left"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--accent-ground)]" />
                  <span>EXPORT CSV</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="w-full flex items-center gap-2 rounded-[3px] px-2.5 py-1.5 font-mono text-[11px] text-[var(--ink-primary)] hover:bg-[var(--bg-recessed)] cursor-pointer text-left"
                >
                  <Link2 className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
                  <span>COPY SCENARIO LINK</span>
                </button>
              </div>
            )}
          </div>

          {/* AI Architect Trigger with 6px Status Dot */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setAiModalOpen(!aiModalOpen)}
            className={cn(
              'h-7 gap-1.5 rounded border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono text-[10px] font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-recessed)] cursor-pointer',
              aiModalOpen && 'border-[var(--accent-quantum)] bg-[var(--bg-recessed)]'
            )}
          >
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full shrink-0',
                hasOrKey ? 'bg-[var(--accent-quantum)]' : 'bg-[var(--ink-secondary)]'
              )}
            />
            <Cpu className="h-3.5 w-3.5 text-[var(--accent-quantum)]" />
            <span className="hidden lg:inline">AI ARCHITECT</span>
          </Button>

          {/* Animated Dark/Light SwitchButton (@kokonutui) */}
          <SwitchButton
            size="sm"
            showLabel={false}
            reveal={false}
            theme={theme}
            onThemeChange={setTheme}
            className="h-7 w-7 rounded border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--ink-primary)] hover:bg-[var(--bg-canvas)] dark:border-[var(--border-hairline)] dark:bg-[var(--bg-recessed)] dark:text-[var(--ink-primary)] dark:hover:bg-[var(--bg-canvas)]"
          />

          <button
            type="button"
            onClick={() => setRightRailOpen(!rightRailOpen)}
            title="Toggle Telemetry Rail"
            className="hidden max-[1279px]:inline-flex items-center justify-center h-7 w-7 rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
          >
            <PanelRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Mobile Domain Switcher Bar (<768px) */}
      <div className="md:hidden shrink-0 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 flex justify-center overflow-x-auto">
        <SlidingDomainTabs value={domain} onChange={setDomain} />
      </div>
    </>
  );
}
