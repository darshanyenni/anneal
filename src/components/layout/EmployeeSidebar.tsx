import { ChevronDown, PanelLeftClose, Upload, X } from 'lucide-react';
import {
  DockDoorIcon,
  OverviewIcon,
  ParcelIcon,
  RoutePathIcon,
  TruckIcon,
  WarehouseIcon,
} from '@/components/icons/LogisticsIcons';
import {
  DEMO_SCENARIOS,
  useSimulationStore,
  type EmployeeSection,
} from '@/store/useSimulationStore';
import { cn } from '@/lib/utils';

const WORKSPACE_LINKS: Array<{
  id: EmployeeSection;
  label: string;
  icon: React.FC<{ className?: string }>;
  accentClass: string;
}> = [
  {
    id: 'overview',
    label: 'Operations Overview',
    icon: OverviewIcon,
    accentClass: 'text-[var(--ink-primary)]',
  },
  {
    id: 'routing',
    label: '01 Route Planner',
    icon: RoutePathIcon,
    accentClass: 'text-[var(--accent-quantum)]',
  },
  {
    id: 'warehouse',
    label: '02 Warehouse Network',
    icon: WarehouseIcon,
    accentClass: 'text-[var(--accent-warehouse)]',
  },
  {
    id: 'scheduling',
    label: '03 Dock Schedule',
    icon: DockDoorIcon,
    accentClass: 'text-[var(--accent-bifurcation)]',
  },
  {
    id: 'shipments',
    label: 'Shipments',
    icon: ParcelIcon,
    accentClass: 'text-[var(--accent-quantum)]',
  },
  {
    id: 'fleet',
    label: 'Fleet',
    icon: TruckIcon,
    accentClass: 'text-[var(--accent-ground)]',
  },
  {
    id: 'datasets',
    label: 'Dataset Upload',
    icon: Upload,
    accentClass: 'text-[var(--accent-warehouse)]',
  },
];

export function EmployeeSidebar() {
  const {
    activeSection,
    setActiveSection,
    returnToHero,
    sidebarOpen,
    setSidebarOpen,
    scenario,
    setScenario,
    params,
  } = useSimulationStore();

  if (!sidebarOpen) return null;

  return (
    <aside
      aria-label="Employee Workspace Sidebar"
      className="w-[244px] shrink-0 border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] flex flex-col justify-between overflow-y-auto select-none z-30 max-[1023px]:z-[1200] max-[1023px]:fixed max-[1023px]:inset-y-0 max-[1023px]:left-0 max-[1023px]:shadow-xl"
    >
      <div className="p-3 space-y-4">
        {/* Brand Header */}
        <div className="flex items-center justify-between pb-2 border-b border-[var(--border-hairline)]">
          <button
            type="button"
            onClick={returnToHero}
            title="Return to NEXUS Home"
            className="flex items-center gap-2 rounded-md px-1 py-0.5 hover:bg-[var(--bg-recessed)] transition-colors cursor-pointer"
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
                rx="3"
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
            <div className="text-left">
              <div className="font-display font-semibold text-[14px] tracking-[-0.02em] text-[var(--ink-primary)] leading-none">
                NEXUS
              </div>
              <div className="font-mono text-[8.5px] tracking-[0.04em] text-[var(--ink-muted)] mt-0.5 uppercase">
                LOGISTICS OPERATIONS SUITE
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="p-1 rounded-md text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-recessed)] cursor-pointer"
            aria-label="Collapse Sidebar"
            title="Collapse Sidebar"
          >
            <PanelLeftClose className="hidden lg:block h-4 w-4" />
            <X className="lg:hidden h-4 w-4" />
          </button>
        </div>

        {/* Scenario Selector */}
        <div className="space-y-1.5">
          <label
            htmlFor="employee-scenario-select"
            className="block font-mono text-[10px] font-medium text-[var(--ink-secondary)]"
          >
            Active Corridor
          </label>
          <div className="relative">
            <select
              id="employee-scenario-select"
              value={scenario.id}
              onChange={(e) => setScenario(e.target.value)}
              className="w-full appearance-none h-8 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] pl-2.5 pr-7 font-mono text-[11px] font-medium text-[var(--ink-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-quantum)] cursor-pointer"
            >
              {DEMO_SCENARIOS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 top-2.5 h-3.5 w-3.5 text-[var(--ink-secondary)]" />
          </div>
          <div className="flex items-center justify-between font-tabular text-[10px] text-[var(--ink-muted)] px-0.5">
            <span>{scenario.region}</span>
            <span>{params.nodeScale}n</span>
          </div>
        </div>

        {/* Workspace Navigation */}
        <div className="space-y-1">
          <div className="px-1 pb-1 font-mono text-[10px] font-medium text-[var(--ink-muted)]">
            Workspaces
          </div>
          <nav className="space-y-1">
            {WORKSPACE_LINKS.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  className={cn(
                    'w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[12px] font-medium transition-colors cursor-pointer border',
                    active
                      ? 'bg-[var(--bg-recessed)] dark:bg-[#1746A2]/75 text-[var(--ink-primary)] border-[var(--border-hairline)] shadow-[inset_0_1px_0_rgba(125,178,255,0.22)]'
                      : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-recessed)]/60 hover:text-[var(--ink-primary)] border-transparent'
                  )}
                >
                  <Icon
                    className={cn(
                      'h-4 w-4',
                      active ? item.accentClass : 'text-[var(--ink-muted)]'
                    )}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Operational Palette Legend */}
      <div className="p-3 border-t border-[var(--border-hairline)] bg-[var(--bg-recessed)]/40 space-y-2">
        <div className="font-mono text-[10px] font-medium text-[var(--ink-secondary)]">
          Operational Key
        </div>
        <div className="grid grid-cols-2 gap-x-2 gap-y-1 font-mono text-[10px] text-[var(--ink-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--accent-classical)]" />
            Classical
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--accent-quantum)]" />
            Quantum
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--accent-warehouse)]" />
            Warehouses
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--accent-ground)]" />
            Feasible
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--accent-warning)]" />
            Warning
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--accent-disruption)]" />
            Disruption
          </span>
        </div>
      </div>
    </aside>
  );
}
