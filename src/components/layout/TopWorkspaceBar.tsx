import { useEffect, useState } from 'react';
import {
  Check,
  Cpu,
  Download,
  FileJson,
  FileSpreadsheet,
  Home,
  Link2,
  PanelLeft,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import SwitchButton from '@/components/kokonutui/switch-button';
import { annealWorkerClient } from '@/engine/workerClient';
import { useTheme } from '@/hooks/useTheme';
import { resolveOpenRouterKey, subscribeRouterConfig } from '@/services/routingConfig';
import {
  useSimulationStore,
  type EmployeeSection,
} from '@/store/useSimulationStore';
import { exportScenarioCsv, exportScenarioJson } from '@/utils/exportState';
import { serializeStateToUrl } from '@/utils/urlState';
import { cn } from '@/lib/utils';

const SECTION_TITLES: Record<EmployeeSection, string> = {
  overview: 'Operations Overview',
  routing: '01 Route Planner',
  warehouse: '02 Warehouse Network',
  scheduling: '03 Dock Schedule',
  shipments: 'Shipment Management',
  fleet: 'Fleet Management',
  datasets: 'Dataset Upload & Export',
};

const VIEW_PRESETS = [
  { id: 'classical', label: 'Classical', pct: 95 },
  { id: 'split', label: 'Split', pct: 50 },
  { id: 'quantum', label: 'Quantum', pct: 5 },
] as const;

export function TopWorkspaceBar() {
  const {
    activeSection,
    sidebarOpen,
    setSidebarOpen,
    domain,
    scenario,
    params,
    phaseCurtain,
    setPhaseCurtain,
    disruptions,
    telemetry,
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

  const isOptimizationView =
    activeSection === 'routing' ||
    activeSection === 'warehouse' ||
    activeSection === 'scheduling';

  const activePreset =
    phaseCurtain >= 75 ? 'classical' : phaseCurtain <= 25 ? 'quantum' : 'split';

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
    setTimeout(() => setLinkCopied(false), 1400);
  };

  return (
    <header className="h-[52px] shrink-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] dark:bg-[#091747] px-3 md:px-4 flex items-center justify-between gap-2 select-none">
      {/* Left: Sidebar Toggle + Module Title */}
      <div className="flex items-center gap-2.5 min-w-0">
        {!sidebarOpen && (
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open Employee Sidebar"
            title="Open Sidebar"
            className="inline-flex items-center justify-center h-8 w-8 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer shrink-0"
          >
            <PanelLeft className="h-4 w-4" />
          </button>
        )}
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          aria-label="Open Mobile Sidebar"
          className={cn(
            'lg:hidden inline-flex items-center justify-center h-8 w-8 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer shrink-0',
            !sidebarOpen && 'hidden'
          )}
        >
          <PanelLeft className="h-4 w-4" />
        </button>

        <div className="min-w-0">
          <div className="font-display text-[14px] font-medium text-[var(--ink-primary)] truncate">
            {SECTION_TITLES[activeSection]}
          </div>
        </div>

        <button
          type="button"
          onClick={returnToHero}
          title="Return to Home Page"
          aria-label="Home"
          className="inline-flex items-center gap-1.5 h-8 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 font-mono text-[11px] font-medium text-[var(--ink-primary)] hover:border-[var(--accent-quantum)] transition-colors cursor-pointer shrink-0"
        >
          <Home className="h-3.5 w-3.5 text-[var(--accent-quantum)]" />
          <span className="hidden sm:inline">Home</span>
        </button>
      </div>

      {/* Center: Classical H vs Quantum H + View Switcher (Optimization Views) */}
      <div className="hidden md:flex items-center gap-3">
        <div className="flex items-center gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 py-1 font-tabular text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-[var(--accent-classical)]">
            <span className="h-2 w-2 rounded-full bg-[var(--accent-classical)]" />
            <span>
              Classical H={telemetry.classicalCost !== null ? telemetry.classicalCost.toFixed(0) : '—'}
            </span>
          </span>
          <span className="text-[var(--ink-muted)]">/</span>
          <span className="inline-flex items-center gap-1.5 text-[var(--accent-quantum)]">
            <span className="h-2 w-2 rounded-full bg-[var(--accent-quantum)]" />
            <span>
              Quantum H={telemetry.quantumCost !== null ? telemetry.quantumCost.toFixed(0) : '—'}
            </span>
          </span>
        </div>

        {isOptimizationView && (
          <div
            role="group"
            aria-label="Comparison View"
            className="flex items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] p-0.5"
          >
            {VIEW_PRESETS.map((preset) => {
              const active = activePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setPhaseCurtain(preset.pct)}
                  className={cn(
                    'px-2.5 py-1 rounded text-[11px] font-mono font-medium transition-colors cursor-pointer',
                    active
                      ? 'bg-[var(--bg-surface)] dark:bg-[#1746A2] text-[var(--ink-primary)] shadow-xs border border-[var(--border-hairline)]'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] border border-transparent'
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Right: AI Architect + Export + Theme */}
      <div className="flex items-center gap-1.5 shrink-0">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => toggleOverlay('architect')}
          className={cn(
            'h-8 gap-1.5 rounded-md border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 font-mono text-[11px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-canvas)] cursor-pointer',
            activeOverlay === 'architect' && 'border-[var(--accent-quantum)]'
          )}
        >
          <span
            className={cn(
              'h-1.5 w-1.5 rounded-full shrink-0',
              hasOrKey ? 'bg-[var(--accent-quantum)]' : 'bg-[var(--ink-muted)]'
            )}
          />
          <Cpu className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
          <span className="hidden sm:inline">AI Architect</span>
        </Button>

        <DropdownMenu
          open={activeOverlay === 'export'}
          onOpenChange={(open) => setActiveOverlay(open ? 'export' : 'none')}
        >
          <DropdownMenuTrigger
            aria-label="Export or Share Scenario"
            className="inline-flex items-center justify-center h-8 w-8 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--ink-primary)] hover:bg-[var(--bg-canvas)] cursor-pointer outline-none"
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
              <span>Export JSON</span>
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
              <span>Export CSV</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={handleCopyLink} className="gap-2 cursor-pointer">
              <Link2 className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
              <span>{linkCopied ? 'Link Copied' : 'Copy Scenario Link'}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <SwitchButton
          size="sm"
          showLabel={false}
          reveal={false}
          theme={theme}
          onThemeChange={setTheme}
          className="h-8 w-8 rounded-md border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--ink-primary)] hover:bg-[var(--bg-canvas)] dark:border-[var(--border-hairline)] dark:bg-[var(--bg-recessed)] dark:text-[var(--ink-primary)]"
        />
      </div>
    </header>
  );
}
