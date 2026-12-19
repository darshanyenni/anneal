import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Cpu,
  Download,
  FileJson,
  FileSpreadsheet,
  LayoutDashboard,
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
import { HeaderStatusCluster } from '@/components/layout/HeaderStatusCluster';
import { annealWorkerClient } from '@/engine/workerClient';
import { resolveOpenRouterKey, subscribeRouterConfig } from '@/services/routingConfig';
import {
  useSimulationStore,
  type EmployeeSection,
  type PortalRole,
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

const PORTAL_META: Record<PortalRole, { label: string; badgeClass: string }> = {
  admin: {
    label: 'ADMIN PORTAL',
    badgeClass: 'border-[#1E6BFF]/45 bg-[#1E6BFF]/15 text-[#60A5FA]',
  },
  employee: {
    label: 'EMPLOYEE PORTAL',
    badgeClass: 'border-[#00D8FF]/45 bg-[#00D8FF]/12 text-[#00D8FF]',
  },
  driver: {
    label: 'DRIVER PORTAL',
    badgeClass: 'border-[#FF8C1A]/45 bg-[#FF8C1A]/15 text-[#FF8C1A]',
  },
};

export function TopWorkspaceBar() {
  const {
    activePortal,
    activeSection,
    sidebarOpen,
    setSidebarOpen,
    domain,
    scenario,
    params,
    phaseCurtain,
    disruptions,
    telemetry,
    activeOverlay,
    setActiveOverlay,
    toggleOverlay,
    returnToDashboardHub,
    goBack,
  } = useSimulationStore();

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
    setTimeout(() => setLinkCopied(false), 1400);
  };

  const portalInfo = PORTAL_META[activePortal];

  return (
    <header className="nexus-glass-panel h-[54px] shrink-0 z-[1100] border-b px-3 md:px-4 flex items-center justify-between gap-2 select-none">
      {/* Left: Persistent Back + Sidebar Toggle + Dashboard Hub + Portal/Module Title */}
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={goBack}
          title="Go back to previous view"
          aria-label="Back"
          className="inline-flex items-center gap-1.5 h-8 rounded-lg border border-[#00D8FF]/45 bg-[#1E6BFF]/15 px-2.5 font-mono text-[11px] font-semibold text-[#00D8FF] shadow-[0_0_12px_rgba(0,216,255,0.22)] hover:bg-[#1E6BFF]/25 transition-all cursor-pointer shrink-0"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back</span>
        </button>

        {!sidebarOpen && (
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open Navigation Sidebar"
            title="Open Sidebar"
            className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer shrink-0"
          >
            <PanelLeft className="h-4 w-4" />
          </button>
        )}
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          aria-label="Open Mobile Sidebar"
          className={cn(
            'lg:hidden inline-flex items-center justify-center h-8 w-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer shrink-0',
            !sidebarOpen && 'hidden'
          )}
        >
          <PanelLeft className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={returnToDashboardHub}
          title="Return to 3-Role Dashboard Hub"
          aria-label="Dashboard"
          className="inline-flex items-center gap-1.5 h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 font-mono text-[11px] font-medium text-[var(--ink-primary)] hover:border-[#00D8FF] transition-colors cursor-pointer shrink-0"
        >
          <LayoutDashboard className="h-3.5 w-3.5 text-[#00D8FF]" />
          <span className="hidden sm:inline">Dashboard</span>
        </button>

        <span
          className={cn(
            'hidden md:inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-semibold tracking-[0.04em] shrink-0',
            portalInfo.badgeClass
          )}
        >
          {portalInfo.label}
        </span>

        <div className="min-w-0">
          <div className="font-display text-[13.5px] font-semibold text-[var(--ink-primary)] truncate leading-tight">
            {activePortal === 'driver' && activeSection === 'overview'
              ? 'Driver Trip Console'
              : SECTION_TITLES[activeSection]}
          </div>
          <div className="hidden xl:block font-mono text-[9.5px] text-[var(--ink-muted)] truncate">
            Welcome back, Darshan!
          </div>
        </div>
      </div>

      {/* Center: Classical H vs Quantum H */}
      <div className="hidden 2xl:flex items-center gap-3">
        <div className="flex items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 py-1 font-tabular text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-[var(--accent-classical)]">
            <span className="h-2 w-2 rounded-full bg-[var(--accent-classical)]" />
            <span>
              Classical H={telemetry.classicalCost !== null ? telemetry.classicalCost.toFixed(0) : '—'}
            </span>
          </span>
          <span className="text-[var(--ink-muted)]">/</span>
          <span className="inline-flex items-center gap-1.5 text-[#00D8FF]">
            <span className="h-2 w-2 rounded-full bg-[#00D8FF]" />
            <span>
              Quantum H={telemetry.quantumCost !== null ? telemetry.quantumCost.toFixed(0) : '—'}
            </span>
          </span>
        </div>
      </div>

      {/* Right: AI Architect + Export + Live Date/Time + Bell + Theme */}
      <div className="flex items-center gap-1.5 shrink-0">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => toggleOverlay('architect')}
          className={cn(
            'h-8 gap-1.5 rounded-lg border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 font-mono text-[11px] font-medium text-[var(--ink-primary)] hover:border-[#00D8FF] cursor-pointer',
            activeOverlay === 'architect' && 'border-[#00D8FF]'
          )}
        >
          <span
            className={cn(
              'h-1.5 w-1.5 rounded-full shrink-0',
              hasOrKey ? 'bg-[#00E58F]' : 'bg-[var(--ink-muted)]'
            )}
          />
          <Cpu className="h-3.5 w-3.5 text-[#00D8FF]" />
          <span className="hidden lg:inline">AI Architect</span>
        </Button>

        <DropdownMenu
          open={activeOverlay === 'export'}
          onOpenChange={(open) => setActiveOverlay(open ? 'export' : 'none')}
        >
          <DropdownMenuTrigger
            aria-label="Export or Share Scenario"
            className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--ink-primary)] hover:border-[#00D8FF] cursor-pointer outline-none"
          >
            {linkCopied ? (
              <Check className="h-3.5 w-3.5 text-[#00E58F]" />
            ) : (
              <Download className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
            )}
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="w-48 border-[var(--border-hairline)] bg-[var(--popover)] text-[var(--ink-primary)] font-mono text-[11px]"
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
              <FileJson className="h-3.5 w-3.5 text-[#1E6BFF]" />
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
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#00E58F]" />
              <span>Export CSV</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={handleCopyLink} className="gap-2 cursor-pointer">
              <Link2 className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
              <span>{linkCopied ? 'Link Copied' : 'Copy Scenario Link'}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <HeaderStatusCluster />
      </div>
    </header>
  );
}
