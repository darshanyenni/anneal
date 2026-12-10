import { useEffect } from 'react';
import { HashRouter, Route, Routes } from 'react-router-dom';
import { TooltipProvider } from '@/components/ui/tooltip';
import { AnnealHero } from '@/components/hero/AnnealHero';
import { TopInstrumentBar } from '@/components/layout/TopInstrumentBar';
import { LeftControlRail } from '@/components/layout/LeftControlRail';
import { BlueprintStage } from '@/components/canvas/BlueprintStage';
import { RightTelemetryRail } from '@/components/layout/RightTelemetryRail';
import { BottomAnnealingDeck } from '@/components/layout/BottomAnnealingDeck';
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
      <div className="min-h-screen w-full bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
        <AnnealHero />
      </div>
    );
  }

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <TopInstrumentBar />
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        <LeftControlRail />
        <BlueprintStage />
        <RightTelemetryRail />
      </div>
      <BottomAnnealingDeck />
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
