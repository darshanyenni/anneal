/**
 * Dedicated Vite Web Worker entrypoint for NEXUS quantum-inspired optimization.
 * Keeps heavy annealing, bifurcation, and delta-rerouting loops off the UI thread.
 */
import './anneal.worker';
