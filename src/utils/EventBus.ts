// CHANGELOG
// v0.1 — Initial: Minimal typed pub/sub event bus (no external dependencies)

type Handler<T = unknown> = (payload: T) => void;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const listeners = new Map<string, Set<Handler<any>>>();

export const EventBus = {
  /**
   * Subscribe to an event.
   * @returns Unsubscribe function — call it to remove the handler.
   */
  on<T>(event: string, handler: Handler<T>): () => void {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event)!.add(handler as Handler<unknown>);
    return () => EventBus.off(event, handler);
  },

  /** Unsubscribe a specific handler from an event. */
  off<T>(event: string, handler: Handler<T>): void {
    listeners.get(event)?.delete(handler as Handler<unknown>);
  },

  /** Emit an event, synchronously calling all registered handlers. */
  emit<T>(event: string, payload: T): void {
    listeners.get(event)?.forEach(h => h(payload));
  },

  /** Remove ALL handlers for an event (useful on scene shutdown). */
  clear(event: string): void {
    listeners.delete(event);
  },

  /** Remove every registered handler across all events. */
  reset(): void {
    listeners.clear();
  },
};

// ── Typed event catalogue ──────────────────────────────────────────────────────
// Extend this as the game grows. Each key is an event name.
export interface WorldEvents {
  'chunk:loaded':   { cx: number; cy: number; dominantBiome: number };
  'chunk:unloaded': { cx: number; cy: number };
  'npc:spawned':    { id: string; archetype: string };
  'npc:died':       { id: string };
  'debug:toggle':   undefined;
}
