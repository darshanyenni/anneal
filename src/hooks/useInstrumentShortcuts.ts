import { useEffect } from 'react';
import { useSimulationStore } from '@/store/useSimulationStore';

export function useInstrumentShortcuts() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        const isTextInput =
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target.isContentEditable ||
          (tag === 'INPUT' &&
            (target as HTMLInputElement).type !== 'range' &&
            (target as HTMLInputElement).type !== 'button');
        if (isTextInput) {
          return;
        }
      }

      const state = useSimulationStore.getState();
      if (state.viewMode !== 'simulator') return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (state.status === 'annealing') {
          state.pauseAnneal();
        } else {
          state.igniteAnneal();
        }
        return;
      }

      if (e.key === 'Escape') {
        if (state.armedChaosTool) {
          state.toggleChaosTool(null);
        } else if (state.aiModalOpen) {
          state.setAiModalOpen(false);
        } else if (state.benchmarkModalOpen) {
          state.setBenchmarkModalOpen(false);
        }
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const lower = e.key.toLowerCase();
      if (lower === 's') {
        if (state.status !== 'annealing') {
          state.stepSimulation();
        }
      } else if (lower === 'r') {
        state.resetSimulation();
      } else if (e.key === '1') {
        state.setDomain('routing');
      } else if (e.key === '2') {
        state.setDomain('warehouse');
      } else if (e.key === '3') {
        state.setDomain('scheduling');
      } else if (lower === 'g') {
        state.setShowGhosts(!state.showGhosts);
      } else if (lower === 'a') {
        state.setAiModalOpen(!state.aiModalOpen);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
