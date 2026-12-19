import {
  Activity,
  ArrowLeft,
  Bell,
  CalendarClock,
  ChevronDown,
  Cpu,
  LayoutDashboard,
  LogOut,
  MapPin,
  PanelLeftClose,
  Settings,
  ShieldAlert,
  Upload,
  User,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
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
  type AdminPortalTab,
  type EmployeePortalTab,
  type EmployeeSection,
} from '@/store/useSimulationStore';
import { cn } from '@/lib/utils';

const EMPLOYEE_MENU_ITEMS: Array<{
  id: EmployeePortalTab | 'route-opt' | 'logout';
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', icon: OverviewIcon },
  { id: 'profile', label: 'My Profile', icon: User },
  { id: 'assigned-trucks', label: 'My Assigned Trucks', icon: TruckIcon },
  { id: 'live-tracking', label: 'Live Tracking', icon: MapPin },
  { id: 'deliveries', label: 'Deliveries & Shipments', icon: ParcelIcon },
  { id: 'route-opt', label: 'Route Optimization', icon: RoutePathIcon },
  { id: 'analytics', label: 'Performance Analytics', icon: Activity },
  { id: 'attendance', label: 'Attendance & Shifts', icon: CalendarClock },
  { id: 'messages', label: 'Messages & Notifications', icon: Bell },
  { id: 'maintenance', label: 'Maintenance Reports', icon: Wrench },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'logout', label: 'Logout / Switch Role', icon: LogOut },
];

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

const ADMIN_MENU_ITEMS: Array<{
  id: string;
  label: string;
  icon: React.FC<{ className?: string }>;
  kind: 'adminTab' | 'section';
  target: AdminPortalTab | EmployeeSection;
}> = [
  { id: 'admin-overview', label: 'Control Tower Overview', icon: OverviewIcon, kind: 'adminTab', target: 'overview' },
  { id: 'routing', label: '01 Route Planner', icon: RoutePathIcon, kind: 'section', target: 'routing' },
  { id: 'warehouse', label: '02 Warehouse Network', icon: WarehouseIcon, kind: 'section', target: 'warehouse' },
  { id: 'scheduling', label: '03 Dock Schedule', icon: DockDoorIcon, kind: 'section', target: 'scheduling' },
  { id: 'fleet', label: 'Fleet & Trucks', icon: TruckIcon, kind: 'section', target: 'fleet' },
  { id: 'incidents', label: 'Incidents & Alerts', icon: ShieldAlert, kind: 'adminTab', target: 'incidents' },
  { id: 'employees', label: 'Employee & Shift Summary', icon: UserCheck, kind: 'adminTab', target: 'employees' },
  { id: 'datasets', label: 'Dataset Upload & Export', icon: Upload, kind: 'section', target: 'datasets' },
];

export function EmployeeSidebar() {
  const {
    activePortal,
    enterPortal,
    adminTab,
    setAdminTab,
    activeSection,
    setActiveSection,
    employeeTab,
    setEmployeeTab,
    incidents,
    returnToDashboardHub,
    sidebarOpen,
    setSidebarOpen,
    scenario,
    setScenario,
    params,
  } = useSimulationStore();

  if (!sidebarOpen) return null;

  const openIncidentCount = incidents.filter((i) => !i.resolved).length;

  return (
    <aside
      aria-label="NEXUS Workspace Sidebar"
      className="nexus-glass-panel w-[250px] shrink-0 border-r flex flex-col justify-between overflow-y-auto select-none z-30 max-[1023px]:z-[1200] max-[1023px]:fixed max-[1023px]:inset-y-0 max-[1023px]:left-0 max-[1023px]:shadow-2xl"
    >
      <div className="p-3 space-y-3.5">
        {/* Neon Brand Header */}
        <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border-hairline)]">
          <button
            type="button"
            onClick={returnToDashboardHub}
            title="Return to NEXUS 3-Role Dashboard Hub"
            className="flex items-center gap-2 rounded-lg px-1 py-0.5 hover:bg-[var(--bg-recessed)] transition-colors cursor-pointer"
          >
            <div className="h-7 w-7 rounded-lg border border-[#00D8FF]/45 bg-gradient-to-br from-[#0B2C7A] to-[#1E6BFF]/60 flex items-center justify-center shadow-[0_0_14px_rgba(0,216,255,0.35)] shrink-0">
              <Cpu className="h-3.5 w-3.5 text-[#00D8FF]" />
            </div>
            <div className="text-left">
              <div className="font-display font-bold text-[13px] tracking-[-0.02em] text-[var(--ink-primary)] leading-none">
                NEXUS
              </div>
              <div className="font-mono text-[8.5px] tracking-[0.04em] text-[#00D8FF] mt-0.5 uppercase">
                {activePortal === 'employee'
                  ? 'NEXUS — EMPLOYEE PORTAL'
                  : activePortal === 'driver'
                    ? 'NEXUS — DRIVER PORTAL'
                    : 'NEXUS — ADMIN PORTAL'}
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

        {/* Top Back to Hub Button */}
        {activePortal === 'employee' ? (
          <button
            type="button"
            onClick={returnToDashboardHub}
            className="w-full flex items-center justify-between gap-2 rounded-lg border border-[#00D8FF]/45 bg-gradient-to-r from-[#0B2C7A]/75 to-[#1E6BFF]/25 px-2.5 py-2 text-left font-mono text-[11px] font-semibold text-white hover:border-[#00D8FF]/80 transition-all cursor-pointer shadow-[0_6px_16px_-8px_rgba(0,216,255,0.45)]"
          >
            <span className="inline-flex items-center gap-1.5">
              <ArrowLeft className="h-3.5 w-3.5 text-[#00D8FF]" />
              <span>Back to Hub</span>
            </span>
            <span className="rounded bg-[#00D8FF]/20 px-1.5 py-0.5 text-[9px] text-[#00D8FF]">
              3 ROLES
            </span>
          </button>
        ) : (
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={returnToDashboardHub}
              className="w-full flex items-center justify-between gap-2 rounded-lg border border-[#00D8FF]/35 bg-gradient-to-r from-[#0B2C7A]/70 to-[#1E6BFF]/25 px-2.5 py-2 text-left font-mono text-[11px] font-semibold text-white hover:border-[#00D8FF]/70 transition-all cursor-pointer shadow-[0_6px_16px_-8px_rgba(0,216,255,0.45)]"
            >
              <span className="inline-flex items-center gap-2">
                <LayoutDashboard className="h-3.5 w-3.5 text-[#00D8FF]" />
                <span>Dashboard Hub</span>
              </span>
              <span className="rounded bg-[#00D8FF]/20 px-1.5 py-0.5 text-[9px] text-[#00D8FF]">
                3 ROLES
              </span>
            </button>

            <div className="grid grid-cols-3 gap-1 pt-0.5">
              {(['admin', 'employee', 'driver'] as const).map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => enterPortal(role, { section: activeSection })}
                  className={cn(
                    'rounded-md border px-1.5 py-1 font-mono text-[9.5px] font-semibold uppercase transition-colors cursor-pointer',
                    activePortal === role
                      ? 'border-[#00D8FF]/55 bg-[#1E6BFF]/25 text-white'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-recessed)]/60 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  )}
                >
                  {role}
                </button>
              ))}
            </div>
          </div>
        )}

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
        {activePortal === 'employee' ? (
          <div className="space-y-1">
            <div className="px-1 pb-1 font-mono text-[10px] font-medium text-[var(--ink-muted)]">
              Employee Menu
            </div>
            <nav className="space-y-0.5">
              {EMPLOYEE_MENU_ITEMS.map((item) => {
                const Icon = item.icon;
                const isRouteOpt = item.id === 'route-opt';
                const isLogout = item.id === 'logout';
                const active = isRouteOpt
                  ? activeSection === 'routing'
                  : !isLogout && activeSection === 'overview' && employeeTab === item.id;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (isLogout) {
                        returnToDashboardHub();
                      } else if (isRouteOpt) {
                        setActiveSection('routing');
                      } else {
                        setEmployeeTab(item.id as EmployeePortalTab);
                      }
                    }}
                    className={cn(
                      'w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] font-medium transition-colors cursor-pointer border',
                      active
                        ? 'bg-[#1E6BFF]/20 text-white border-[#00D8FF]/45 shadow-[0_0_12px_rgba(0,216,255,0.18)]'
                        : isLogout
                          ? 'text-[#FF8C1A] hover:bg-[#FF8C1A]/10 border-transparent'
                          : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-recessed)]/60 hover:text-[var(--ink-primary)] border-transparent'
                    )}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Icon
                        className={cn(
                          'h-3.5 w-3.5 shrink-0',
                          active
                            ? 'text-[#00D8FF]'
                            : isLogout
                              ? 'text-[#FF8C1A]'
                              : 'text-[var(--ink-muted)]'
                        )}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.id === 'messages' && openIncidentCount > 0 && (
                      <span className="rounded-full bg-[#FF8C1A] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#04081A]">
                        {openIncidentCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        ) : activePortal === 'admin' ? (
          <div className="space-y-1">
            <div className="px-1 pb-1 font-mono text-[10px] font-medium text-[var(--ink-muted)]">
              Control Tower
            </div>
            <nav className="space-y-0.5">
              {ADMIN_MENU_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  item.kind === 'adminTab'
                    ? activeSection === 'overview' && adminTab === item.target
                    : activeSection === item.target;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.kind === 'adminTab') {
                        setAdminTab(item.target as AdminPortalTab);
                      } else {
                        setActiveSection(item.target as EmployeeSection);
                      }
                    }}
                    className={cn(
                      'w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] font-medium transition-colors cursor-pointer border',
                      active
                        ? 'bg-[#1E6BFF]/20 text-white border-[#00D8FF]/45 shadow-[0_0_12px_rgba(0,216,255,0.18)]'
                        : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-recessed)]/60 hover:text-[var(--ink-primary)] border-transparent'
                    )}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Icon
                        className={cn(
                          'h-3.5 w-3.5 shrink-0',
                          active ? 'text-[#00D8FF]' : 'text-[var(--ink-muted)]'
                        )}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.id === 'incidents' && openIncidentCount > 0 && (
                      <span className="rounded-full bg-[#FF8C1A] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#04081A]">
                        {openIncidentCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        ) : (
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
                        ? 'bg-[var(--bg-recessed)] text-[var(--ink-primary)] border-[var(--border-hairline)]'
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
        )}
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
