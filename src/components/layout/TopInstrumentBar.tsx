import { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  Cpu,
  Download,
  FileJson,
  FileSpreadsheet,
  Link2,
} from 'lucide-react';
import SwitchButton from '@/components/kokonutui/switch-button';
import { SlidingDomainTabs } from '@/components/custom/SlidingDomainTabs';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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

export function TopInstrumentBar() {
  const {
    domain,
    setDomain,
    scenario,
    setScenario,
    params,
    phaseCurtain,
    disruptions,
    activeOverlay,
    setActiveOverlay,
    toggleOverlay,
    returnToHero,
  } = useSimulationStore();

  const { theme, setTheme } = useTheme();
  const [linkCopied, setLinkCopied] = useState(false);
  const [hasOrKey, setHasOrKey] = useState<boolean>(() =>
    Boolean(resolveOpenRouterKey())
  );

  useEffect(() => {
    return subscribeRouterConfig(() => {
      setHasOrKey(Boolean(resolveOpenRouterKey()));
    });
  }, []);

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
    }, 1400);
  };

  return (
    <header className="shrink-0 z-40 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/82 backdrop-blur-md select-none">
      {/* Primary Row: 48px on mobile, 52px on desktop */}
      <div className="h-12 md:h-[52px] px-3 md:px-4 flex items-center justify-between gap-2">
        {/* Left Zone: ANNEAL Logo + Compact Scenario Picker */}
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          <button
            type="button"
            onClick={returnToHero}
            title="Return to ANNEAL Overview"
            className="flex items-center gap-2 rounded-md px-1 py-0.5 hover:bg-[var(--bg-recessed)] transition-colors cursor-pointer shrink-0"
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
            <span className="font-display font-bold text-[14px] md:text-[15px] tracking-[-0.03em] text-[var(--ink-primary)]">
              ANNEAL
            </span>
          </button>

          {/* Desktop Scenario Picker */}
          <div className="hidden md:flex relative items-center">
            <label htmlFor="demo-scenario-select-desktop" className="sr-only">
              Demo Scenario
            </label>
            <select
              id="demo-scenario-select-desktop"
              value={scenario.id}
              onChange={(e) => setScenario(e.target.value)}
              className="appearance-none h-7 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)]/90 pl-2.5 pr-7 font-mono text-[11px] font-medium text-[var(--ink-primary)] hover:border-[var(--ink-muted)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-quantum)] cursor-pointer max-w-[175px] truncate"
            >
              {DEMO_SCENARIOS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-[var(--ink-secondary)]" />
          </div>
        </div>

        {/* Center Zone (Desktop >= 768px): Smooth Sliding 3-Domain Segmented Control */}
        <div className="hidden md:flex items-center justify-center">
          <SlidingDomainTabs value={domain} onChange={setDomain} layoutId="domain-tab-desktop" />
        </div>

        {/* Right Zone: Mobile Scenario Pill + AI Architect + Export + Theme Switcher */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Mobile Compact Scenario Pill */}
          <div className="flex md:hidden relative items-center">
            <label htmlFor="demo-scenario-select-mobile" className="sr-only">
              Demo Scenario
            </label>
            <select
              id="demo-scenario-select-mobile"
              value={scenario.id}
              onChange={(e) => setScenario(e.target.value)}
              className="appearance-none h-7 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)]/90 pl-2 pr-5 font-mono text-[10px] font-medium text-[var(--ink-primary)] focus:outline-none cursor-pointer max-w-[116px] truncate"
            >
              {DEMO_SCENARIOS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-1.5 h-3 w-3 text-[var(--ink-secondary)]" />
          </div>

          {/* AI Architect Pill */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => toggleOverlay('architect')}
            aria-label="Toggle AI Architect"
            className={cn(
              'h-7 gap-1.5 rounded-md border-[var(--border-hairline)] bg-[var(--bg-recessed)]/80 px-2 font-mono text-[10px] font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-recessed)] cursor-pointer',
              activeOverlay === 'architect' && 'border-[var(--accent-quantum)] bg-[var(--bg-surface)]'
            )}
          >
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full shrink-0',
                hasOrKey ? 'bg-[var(--accent-quantum)]' : 'bg-[var(--ink-secondary)]'
              )}
            />
            <Cpu className="h-3.5 w-3.5 text-[var(--accent-quantum)]" />
            <span className="hidden md:inline">AI ARCHITECT</span>
          </Button>

          {/* Export DropdownMenu (shadcn) */}
          <DropdownMenu
            open={activeOverlay === 'export'}
            onOpenChange={(open) => setActiveOverlay(open ? 'export' : 'none')}
          >
            <DropdownMenuTrigger
              aria-label="Export or Share Scenario"
              className="inline-flex items-center justify-center h-7 w-7 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)]/80 text-[var(--ink-primary)] hover:bg-[var(--bg-recessed)] cursor-pointer outline-none"
            >
              {linkCopied ? (
                <Check className="h-3.5 w-3.5 text-[var(--accent-ground)]" />
              ) : (
                <Download className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
              )}
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-48 border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] font-mono text-[11px]"
            >
              <DropdownMenuItem
                onClick={() =>
                  exportScenarioJson(
                    { domain, scenario, params, disruptions },
                    annealWorkerClient.getLatestSnapshot()
                  )
                }
                className="gap-2 cursor-pointer"
              >
                <FileJson className="h-3.5 w-3.5 text-[var(--accent-quantum)]" />
                <span>EXPORT JSON</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() =>
                  exportScenarioCsv(
                    { domain, scenario, params },
                    annealWorkerClient.getLatestSnapshot()
                  )
                }
                className="gap-2 cursor-pointer"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--accent-ground)]" />
                <span>EXPORT CSV</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleCopyLink} className="gap-2 cursor-pointer">
                <Link2 className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
                <span>{linkCopied ? 'LINK COPIED' : 'COPY SCENARIO LINK'}</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Animated Dark/Light SwitchButton */}
          <SwitchButton
            size="sm"
            showLabel={false}
            reveal={false}
            theme={theme}
            onThemeChange={setTheme}
            className="h-7 w-7 rounded-md border-[var(--border-hairline)] bg-[var(--bg-recessed)]/80 text-[var(--ink-primary)] hover:bg-[var(--bg-recessed)] dark:border-[var(--border-hairline)] dark:bg-[var(--bg-recessed)]/80 dark:text-[var(--ink-primary)]"
          />
        </div>
      </div>

      {/* Mobile Row 2 (< 768px): Full-Width Equal-Thirds Sliding Tabs */}
      <div className="flex md:hidden h-10 px-3 pb-1.5 items-center">
        <SlidingDomainTabs
          value={domain}
          onChange={setDomain}
          fullWidth
          layoutId="domain-tab-mobile"
        />
      </div>
    </header>
  );
}
