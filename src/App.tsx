import { useEffect } from 'react';
import { HashRouter, Route, Routes } from 'react-router-dom';
import { TooltipProvider } from '@/components/ui/tooltip';
import { EmployeeSidebar } from '@/components/layout/EmployeeSidebar';
import { TopWorkspaceBar } from '@/components/layout/TopWorkspaceBar';
import { FixedControlBar } from '@/components/deck/FixedControlBar';
import { OperationsOverview } from '@/components/sections/OperationsOverview';
import { FleetShipmentsView } from '@/components/sections/FleetShipmentsView';
import { ShipmentsManagementView } from '@/components/sections/ShipmentsManagementView';
import { DatasetUploadView } from '@/components/sections/DatasetUploadView';
import { RouteOptimizationWorkspace } from '@/components/sections/RouteOptimizationWorkspace';
import { HubLatticeWorkspace } from '@/components/sections/HubLatticeWorkspace';
import { WaveScheduleWorkspace } from '@/components/sections/WaveScheduleWorkspace';
import { TelemetrySheet } from '@/components/layout/TelemetrySheet';
import { BenchmarkModal } from '@/components/modals/BenchmarkModal';
import { HamiltonianArchitectDrawer } from '@/components/architect/HamiltonianArchitectDrawer';
import { useInstrumentShortcuts } from '@/hooks/useInstrumentShortcuts';
import { useSimulationStore } from '@/store/useSimulationStore';

function Workbench() {
  const initEngine = useSimulationStore((s) => s.initEngine);
  const activeSection = useSimulationStore((s) => s.activeSection);
  useInstrumentShortcuts();

  useEffect(() => {
    initEngine();
  }, [initEngine]);

  return (
    <div className="h-[100dvh] w-[100dvw] overflow-hidden flex bg-[var(--bg-canvas)] text-[var(--ink-primary)] relative">
      {/* Left Collapsible Employee Sidebar */}
      <EmployeeSidebar />

      {/* Right Main Column: Top Workspace Bar + Unobstructed Center Stage + Fixed Bottom Control Bar */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
        <TopWorkspaceBar />

        <div className="flex-1 min-h-0 flex relative overflow-hidden">
          {activeSection === 'overview' && <OperationsOverview />}
          {activeSection === 'shipments' && <ShipmentsManagementView />}
          {activeSection === 'fleet' && <FleetShipmentsView />}
          {activeSection === 'datasets' && <DatasetUploadView />}
          {activeSection === 'routing' && <RouteOptimizationWorkspace />}
          {activeSection === 'warehouse' && <HubLatticeWorkspace />}
          {activeSection === 'scheduling' && <WaveScheduleWorkspace />}
        </div>

        <FixedControlBar />
      </div>

      <TelemetrySheet />
      <BenchmarkModal />
      <HamiltonianArchitectDrawer />
    </div>
  );
}

export function App() {
  return (
    <TooltipProvider>
      <HashRouter>
        <Routes>
          <Route path="*" element={<Workbench />} />
        </Routes>
      </HashRouter>
    </TooltipProvider>
  );
}

export default App;
