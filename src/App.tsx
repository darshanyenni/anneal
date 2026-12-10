import { useEffect } from 'react';
import { HashRouter, Route, Routes } from 'react-router-dom';
import { TooltipProvider } from '@/components/ui/tooltip';
import { AnnealHero } from '@/components/hero/AnnealHero';
import { TopInstrumentBar } from '@/components/layout/TopInstrumentBar';
import { BlueprintStage } from '@/components/canvas/BlueprintStage';
import { FloatingCommandDock } from '@/components/deck/FloatingCommandDock';
import { TelemetrySheet } from '@/components/layout/TelemetrySheet';
import { BenchmarkModal } from '@/components/modals/BenchmarkModal';
import { HamiltonianArchitectDrawer } from '@/components/architect/HamiltonianArchitectDrawer';
import { useInstrumentShortcuts } from '@/hooks/useInstrumentShortcuts';
import { useSimulationStore } from '@/store/useSimulationStore';

function Workbench() {
  const initEngine = useSimulationStore((s) => s.initEngine);
  const viewMode = useSimulationStore((s) => s.viewMode);
  useInstrumentShortcuts();

  useEffect(() => {
    initEngine();
  }, [initEngine]);

  if (viewMode === 'hero') {
    return (
      <div className="min-h-[100dvh] w-full bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
        <AnnealHero />
      </div>
    );
  }

  return (
    <div className="h-[100dvh] w-[100dvw] overflow-hidden flex flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)] relative">
      <TopInstrumentBar />
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        <BlueprintStage />
      </div>
      <FloatingCommandDock />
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
