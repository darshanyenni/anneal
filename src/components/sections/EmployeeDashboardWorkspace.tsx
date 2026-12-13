import { ArrowLeft } from 'lucide-react';
import {
  DockDoorIcon,
  OverviewIcon,
  ParcelIcon,
  RoutePathIcon,
  TruckIcon,
  WarehouseIcon,
} from '@/components/icons/LogisticsIcons';
import { Upload } from 'lucide-react';
import { OperationsOverview } from '@/components/sections/OperationsOverview';
import { ShipmentsManagementView } from '@/components/sections/ShipmentsManagementView';
import { FleetShipmentsView } from '@/components/sections/FleetShipmentsView';
import { DatasetUploadView } from '@/components/sections/DatasetUploadView';
import { useSimulationStore, type EmployeeSection } from '@/store/useSimulationStore';
import { cn } from '@/lib/utils';

const EMPLOYEE_TABS: Array<{
  id: Extract<EmployeeSection, 'overview' | 'shipments' | 'fleet' | 'datasets'>;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Operations Overview', icon: OverviewIcon },
  { id: 'shipments', label: 'Shipment Management', icon: ParcelIcon },
  { id: 'fleet', label: 'Fleet Management', icon: TruckIcon },
  { id: 'datasets', label: 'Dataset Upload & Export', icon: Upload },
];

export function EmployeeDashboardWorkspace() {
  const { activeSection, setActiveSection, returnToHero } = useSimulationStore();

  return (
    <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden bg-[var(--bg-canvas)]">
      {/* Persistent Employee Operations Sub-Header & 4 Focused Tabs */}
      <div className="shrink-0 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 pt-2.5 pb-0 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={returnToHero}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 py-1 font-mono text-[11px] font-medium text-[var(--ink-primary)] hover:border-[var(--ink-muted)] transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Home</span>
            </button>
            <span className="hidden sm:inline font-mono text-[11px] text-[var(--ink-muted)]">
              NEXUS Employee Operations
            </span>
          </div>

          {/* Quick Jump Links to Optimization Modules */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveSection('routing')}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 py-1 font-mono text-[10px] font-medium text-[var(--ink-primary)] hover:border-[var(--accent-quantum)] cursor-pointer"
            >
              <RoutePathIcon className="h-3 w-3 text-[var(--accent-quantum)]" />
              <span>01 Route Planner</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('warehouse')}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 py-1 font-mono text-[10px] font-medium text-[var(--ink-primary)] hover:border-[var(--accent-warehouse)] cursor-pointer"
            >
              <WarehouseIcon className="h-3 w-3 text-[var(--accent-warehouse)]" />
              <span>02 Warehouse Network</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('scheduling')}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 py-1 font-mono text-[10px] font-medium text-[var(--ink-primary)] hover:border-[var(--accent-bifurcation)] cursor-pointer"
            >
              <DockDoorIcon className="h-3 w-3 text-[var(--accent-bifurcation)]" />
              <span>03 Dock Schedule</span>
            </button>
          </div>
        </div>

        {/* 4 Focused Operational Tabs */}
        <div
          role="tablist"
          aria-label="Employee Dashboard Sections"
          className="flex items-center gap-1 overflow-x-auto"
        >
          {EMPLOYEE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveSection(tab.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 px-3 py-2 font-mono text-[11px] font-medium border-b-2 whitespace-nowrap transition-colors cursor-pointer',
                  active
                    ? 'border-[var(--accent-quantum)] text-[var(--ink-primary)]'
                    : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                )}
              >
                <Icon
                  className={cn(
                    'h-3.5 w-3.5',
                    active ? 'text-[var(--accent-quantum)]' : 'text-[var(--ink-muted)]'
                  )}
                />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Tab Content */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        {activeSection === 'overview' && <OperationsOverview />}
        {activeSection === 'shipments' && <ShipmentsManagementView />}
        {activeSection === 'fleet' && <FleetShipmentsView />}
        {activeSection === 'datasets' && <DatasetUploadView />}
      </div>
    </div>
  );
}
