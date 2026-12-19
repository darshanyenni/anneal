import { useState } from 'react';
import { ArrowLeft, Bot, Send, Sparkles, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { annealWorkerClient } from '@/engine/workerClient';
import { useSimulationStore } from '@/store/useSimulationStore';
import { formatINR } from '@/utils/currency';

interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

const QUICK_PROMPTS = [
  'Which truck has space left?',
  'Show delayed stops',
  'Next stop for T1',
  'Compare fuel savings',
];

export function EmployeeAiAssistantDrawer() {
  const {
    aiAssistantOpen,
    setAiAssistantOpen,
    fleet,
    truckLocations,
    incidents,
    fuelPricePerL,
    fuelEfficiencyKmPerL,
  } = useSimulationStore();

  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Hello Darshan! Ask me about truck capacity headroom, delayed vehicles, next stops, or Classical vs. Quantum fuel savings.',
    },
  ]);

  if (!aiAssistantOpen) return null;

  const answerFromLiveState = (query: string): string => {
    const q = query.toLowerCase();
    const snap = annealWorkerClient.getLatestSnapshot();
    const graph = snap?.graph;
    const nodes = graph?.nodes ?? [];
    const qSol = snap?.quantumSolution.kind === 'routing' ? snap.quantumSolution : null;
    const cSol = snap?.classicalSolution.kind === 'routing' ? snap.classicalSolution : null;
    const routes = qSol?.routes ?? [];

    if (q.includes('space') || q.includes('capacity') || q.includes('headroom') || q.includes('left')) {
      const summaries = fleet.slice(0, 8).map((veh, idx) => {
        const route = routes[idx] ?? [];
        const load = route.reduce((s, nid) => s + (nodes[nid]?.demand ?? 0), 0);
        const cap = veh.maxCapacity || qSol?.vehicleCapacity || 158;
        return { id: `T${idx + 1}`, left: cap - load, load, cap };
      });
      const best = [...summaries].sort((a, b) => b.left - a.left).slice(0, 3);
      return `Top available capacity: ${best
        .map((b) => `${b.id} (${b.left}u free, ${b.load}/${b.cap}u)`)
        .join(' · ')}.`;
    }

    if (q.includes('delay') || q.includes('incident') || q.includes('issue')) {
      const delayedTrucks = Object.values(truckLocations).filter(
        (t) => t.status === 'Delayed'
      );
      const openInc = incidents.filter((i) => !i.resolved);
      if (delayedTrucks.length === 0 && openInc.length === 0) {
        return 'All trucks are currently operating on schedule with 0 delayed flags and 0 open incidents.';
      }
      const dTxt =
        delayedTrucks.length > 0
          ? `Delayed trucks: ${delayedTrucks.map((t) => `${t.truckId} at ${t.locationLabel}`).join(', ')}.`
          : '';
      const iTxt =
        openInc.length > 0
          ? ` Open incidents: ${openInc.map((i) => `${i.id} (${i.truckId}: ${i.category})`).join(', ')}.`
          : '';
      return `${dTxt}${iTxt}`.trim();
    }

    if (q.includes('fuel') || q.includes('saving') || q.includes('quantum') || q.includes('route')) {
      const cDist = cSol?.totalDistanceKm ?? 0;
      const qDist = qSol?.totalDistanceKm ?? 0;
      const savedKm = Math.max(0, cDist - qDist);
      const savedInr =
        (savedKm / Math.max(0.5, fuelEfficiencyKmPerL)) * fuelPricePerL;
      return `Quantum-Inspired routing cuts total distance from ${cDist.toFixed(1)} km to ${qDist.toFixed(1)} km (−${savedKm.toFixed(1)} km), saving ${formatINR(savedInr)} in fuel.`;
    }

    const matchTruck = q.match(/t(\d+)/i);
    const tIdx = matchTruck ? Math.max(0, Number(matchTruck[1]) - 1) : 0;
    const tKey = `T${tIdx + 1}`;
    const tRoute = routes[tIdx] ?? [];
    const loc = truckLocations[tKey];
    const stopIdx = Math.min(Math.max(0, tRoute.length - 1), loc?.currentStopIndex ?? 0);
    const nextNode = tRoute[stopIdx] !== undefined ? nodes[tRoute[stopIdx]] : undefined;
    return nextNode
      ? `${tKey} is currently ${loc?.status ?? 'En Route'} near ${loc?.locationLabel ?? 'VIZAG-AP CORE'}. Next stop: #${stopIdx + 1} ${nextNode.label} (${nextNode.demand}u, window ${nextNode.windowStart}h–${nextNode.windowEnd}h).`
      : `${tKey} is currently at ${loc?.locationLabel ?? 'VIZAG-AP CORE'} with ${tRoute.length} assigned stops.`;
  };

  const sendQuery = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const reply = answerFromLiveState(trimmed);
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text: trimmed },
      { id: `a-${Date.now() + 1}`, role: 'assistant', text: reply },
    ]);
    setInput('');
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[1420] pointer-events-none flex justify-end">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setAiAssistantOpen(false)}
          className="pointer-events-auto flex-1 bg-black/40 backdrop-blur-[2px]"
          aria-hidden="true"
        />
        <motion.aside
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', stiffness: 360, damping: 32 }}
          aria-label="AI Employee Assistant Drawer"
          className="pointer-events-auto w-full max-w-[400px] h-full nexus-glass-panel border-l flex flex-col overflow-hidden shadow-2xl"
        >
          <div className="shrink-0 border-b border-[var(--border-hairline)] p-4 flex items-center justify-between gap-2 bg-[var(--bg-recessed)]/60">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAiAssistantOpen(false)}
                className="inline-flex items-center gap-1 h-7 rounded-lg border border-[#00D8FF]/45 bg-[#1E6BFF]/15 px-2 font-mono text-[10px] font-semibold text-[#00D8FF] cursor-pointer"
              >
                <ArrowLeft className="h-3 w-3" />
                <span>Back</span>
              </button>
              <div className="flex items-center gap-1.5">
                <Bot className="h-4 w-4 text-[#00D8FF]" />
                <span className="font-display text-[14px] font-bold text-[var(--ink-primary)]">
                  AI Employee Assistant
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAiAssistantOpen(false)}
              aria-label="Close AI Employee Assistant"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="p-3 border-b border-[var(--border-hairline)] flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => sendQuery(p)}
                className="inline-flex items-center gap-1 rounded-full border border-[#00D8FF]/35 bg-[#1E6BFF]/12 px-2.5 py-1 font-mono text-[10px] text-[#00D8FF] hover:bg-[#1E6BFF]/25 cursor-pointer"
              >
                <Sparkles className="h-2.5 w-2.5" />
                <span>{p}</span>
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
            {messages.map((m) => (
              <div
                key={m.id}
                className={
                  m.role === 'user'
                    ? 'ml-8 rounded-xl border border-[#1E6BFF]/50 bg-[#1E6BFF]/20 px-3 py-2 font-mono text-[11px] text-white'
                    : 'mr-6 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-recessed)]/85 px-3 py-2.5 font-mono text-[11px] text-[var(--ink-primary)] leading-relaxed'
                }
              >
                {m.text}
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendQuery(input);
            }}
            className="shrink-0 border-t border-[var(--border-hairline)] p-3 flex items-center gap-2 bg-[var(--bg-recessed)]/60"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about trucks, stops, delays..."
              className="flex-1 h-9 rounded-lg border border-[var(--border-hairline)] bg-[#04081A]/75 px-3 font-mono text-[11px] text-[var(--ink-primary)] focus:outline-none focus:ring-1 focus:ring-[#00D8FF]"
            />
            <button
              type="submit"
              aria-label="Send message"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#1E6BFF] hover:bg-[#1557D6] text-white cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </motion.aside>
      </div>
    </AnimatePresence>
  );
}
