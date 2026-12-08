# ANNEAL — Quantum-Inspired Logistics Field Simulator

**ANNEAL** is an interactive, browser-native quantum-inspired optimization workbench covering three high-scale logistics domains: **Route Optimization (`01 ROUTE FIELD` — CVRP)**, **Warehouse Allocation (`02 HUB LATTICE` — Capacitated Facility Location)**, and **Supply Chain Scheduling (`03 WAVE SCHEDULE` — Multi-Echelon Dock & Wave Scheduling)**. Every route, hub assignment, schedule block, Hamiltonian energy reading, and benchmark sweep is computed live inside a dedicated Web Worker across `50–500` nodes with a 60fps HiDPI Phase Curtain canvas comparing Classical Heuristics against Quantum-Inspired solvers in real time.

---

## Mathematical Formulations & Solvers

### 1. Route Optimization (CVRP) — Simulated Quantum Annealing (SQA)
- **Objective Hamiltonian:**
  $$H = \sum_{\text{routes}} \text{dist}(r) + \lambda_{\text{cap}} \sum_r \max(0, \text{load}_r - Q)^2 + \lambda_{\text{chaos}} \sum \text{penalty}(\text{disrupted edges})$$
- **Classical Baseline:** Greedy Nearest-Neighbor + capacity-constrained sequential dispatch (`solveRoutingClassical`), producing realistic route crossings and uneven fleet loads.
- **Quantum-Inspired Solver (`RoutingSqaSolver`):** Path-Integral Monte Carlo across $M \in \{4, 8, 16\}$ Trotter replicas coupled via inter-replica transverse coupling $J_\perp = -\frac{T}{2}\ln\tanh(\frac{\Gamma}{M \cdot T + \epsilon})$, executing $O(1)$ incremental 2-opt, Or-opt, and inter-route swap moves with $\Gamma$-driven tunneling jumps.

### 2. Warehouse Allocation (Capacitated p-Median QUBO) — Binary SQA
- **Objective Hamiltonian:**
  $$H = \sum_i w_i \cdot d(i, h(i)) + \lambda_{\text{cap}} \sum_h \max(0, \text{load}_h - C_h) + \lambda_{\text{bal}} \text{Var}(\text{load}_h)$$
- **Classical Baseline:** Farthest-first greedy k-center seeding (`solveWarehouseClassical`), exhibiting hub overload spikes.
- **Quantum-Inspired Solver (`WarehouseSqaSolver`):** Binary SQA over hub activation vectors $y_j \in \{0, 1\}$ across $M$ Trotter replicas, rebalancing territorial catchments and eliminating capacity bottlenecks.

### 3. Supply Chain Scheduling — Ballistic Simulated Bifurcation (bSB)
- **Objective Hamiltonian:** Minimizes wave makespan, tardiness penalties, and dock contention overlaps ($J_{ij}$ Ising conflict matrix).
- **Classical Baseline:** Greedy Earliest-Due-Date / First-Fit assignment (`solveSchedulingClassical`).
- **Quantum-Inspired Solver (`SchedulingBifurcationSolver`):** Symplectic Euler integration of coupled continuous oscillators $(x_i, y_i)$ bounded by ballistic walls $x_i \in [-1, +1]$, modulated live by Transverse Field $\Gamma$ and Thermal Temperature $T$, projecting oscillator phases into conflict-free dock/time-slot assignments.

---

## Architecture & Budget-Proof OpenRouter Routing

```
┌─────────────────────────────────────────────────────────────────────────┐
│ React 19 + Zustand Workbench (100vw × 100vh)                            │
│  ├─ TopInstrumentBar (Domains, Scenarios, JSON/CSV/URL Export, Architect)│
│  ├─ BlueprintStage (HiDPI Canvas + ctx.clip() Phase Curtain + Reticle)  │
│  ├─ RightTelemetryRail (Live KPIs, Shock Recovery, H(t) Convergence)    │
│  └─ BottomAnnealingDeck (Γ/T/M Scrubbers, 1D Tunneling Oscilloscope)    │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ Typed Worker Commands / 25fps Snapshots
                                ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Dedicated Web Worker (src/workers/anneal.worker.ts)                     │
│  ├─ Deterministic Mulberry32 Topologies (Deccan, Rotterdam, Tokyo, Pac) │
│  ├─ SQA (Routing, Warehouse) & Ballistic Bifurcation (Scheduling)       │
│  └─ Warm-Start Re-Annealing on Chaos Shockwaves & 50→500N Benchmarks    │
└─────────────────────────────────────────────────────────────────────────┘
```

### Two-Tier OpenRouter Routing (`src/services/openRouterClient.ts`)
- **Zero-Key First:** Works immediately out of the box without an API key via a deterministic local compiler & QUBO auditor (`src/services/offlineArchitect.ts`).
- **BYOK Session Storage:** Optional OpenRouter key stored in `sessionStorage` only (`anneal_or_key`), never persisted to tracked bundles.
- **Tier 1 (`01 COMPILE`):** Fast/free natural-language topology & chaos compilation (`google/gemma-4-26b-a4b-it:free` → `nvidia/nemotron-3.5-lightning:free` → `openrouter/free` → local fallback).
- **Tier 2 (`02 QUBO AUDIT`):** On-demand deep reasoning Hamiltonian audit (`nvidia/nemotron-3-ultra-550b-a55b:free` → `deepseek/deepseek-r1-0528` → `openrouter/free` → local fallback).

---

## Local Development & Build

```bash
npm install
npm run dev      # Start Vite dev server
npm run build    # TypeScript check + production build to dist/
npm run preview  # Serve production build locally
```

Optional environment variable (for local dev only; never commit secrets):
```bash
# .env
VITE_OPENROUTER_API_KEY=sk-or-v1-...
```
