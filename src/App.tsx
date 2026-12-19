import { useEffect } from 'react';
import { HashRouter, Route, Routes } from 'react-router-dom';
import { TooltipProvider } from '@/components/ui/tooltip';
import { AnnealHero } from '@/components/hero/AnnealHero';
import { EmployeeSidebar } from '@/components/layout/EmployeeSidebar';
import { TopWorkspaceBar } from '@/components/layout/TopWorkspaceBar';
import { FixedControlBar } from '@/components/deck/FixedControlBar';
import { EmployeeDashboardWorkspace } from '@/components/sections/EmployeeDashboardWorkspace';
import { RouteOptimizationWorkspace } from '@/components/sections/RouteOptimizationWorkspace';
import { HubLatticeWorkspace } from '@/components/sections/HubLatticeWorkspace';
import { WaveScheduleWorkspace } from '@/components/sections/WaveScheduleWorkspace';
import { TelemetrySheet } from '@/components/layout/TelemetrySheet';
import { BenchmarkModal } from '@/components/modals/BenchmarkModal';
import { HamiltonianArchitectDrawer } from '@/components/architect/HamiltonianArchitectDrawer';
import { TruckDetailsDrawer } from '@/components/drawers/TruckDetailsDrawer';
import { EmployeeAiAssistantDrawer } from '@/components/sections/EmployeeAiAssistantDrawer';
import { useInstrumentShortcuts } from '@/hooks/useInstrumentShortcuts';
import { useSimulationStore } from '@/store/useSimulationStore';

function Workbench() {
  const initEngine = useSimulationStore((s) => s.initEngine);
  const viewMode = useSimulationStore((s) => s.viewMode);
  const activeSection = useSimulationStore((s) => s.activeSection);
  useInstrumentShortcuts();

  useEffect(() => {
    initEngine();
  }, [initEngine]);

  if (viewMode === 'hero') {
    return (
      <div className="nexus-midnight-bg min-h-[100dvh] w-full bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
        <AnnealHero />
      </div>
    );
  }

  return (
    <div className="nexus-midnight-bg h-[100dvh] w-[100dvw] overflow-hidden flex bg-[var(--bg-canvas)] text-[var(--ink-primary)] relative">
      {/* Left Collapsible Employee Sidebar */}
      <EmployeeSidebar />

      {/* Right Main Column: Top Workspace Bar + Unobstructed Center Stage + Fixed Bottom Control Bar */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
        <TopWorkspaceBar />

        <div className="flex-1 min-h-0 flex relative overflow-hidden">
          {(activeSection === 'overview' ||
            activeSection === 'shipments' ||
            activeSection === 'fleet' ||
            activeSection === 'datasets') && <EmployeeDashboardWorkspace />}
          {activeSection === 'routing' && <RouteOptimizationWorkspace />}
          {activeSection === 'warehouse' && <HubLatticeWorkspace />}
          {activeSection === 'scheduling' && <WaveScheduleWorkspace />}
        </div>

        <FixedControlBar />
      </div>

      <TelemetrySheet />
      <BenchmarkModal />
      <HamiltonianArchitectDrawer />
      <TruckDetailsDrawer />
      <EmployeeAiAssistantDrawer />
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
