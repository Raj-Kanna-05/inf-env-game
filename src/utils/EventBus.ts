// CHANGELOG
// v0.1 — Initial: Minimal typed pub/sub event bus (no external dependencies)
// v0.2 — Phase 4+: Added npc:spawn_requested, godpower:changed, npc:memory_added event types.
// v0.3 — Phase 4.3: Added time:phase_changed and weather:changed event types.
// v0.4 — Phase 4: Added building:constructed event type for BuildingSystem -> ChroniclePanel.
// v0.5 — Phase 4 Sprint D: Added combat:skirmish event type for CombatSystem -> ChroniclePanel.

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
  'chunk:loaded':        { cx: number; cy: number; dominantBiome: number };
  'chunk:unloaded':      { cx: number; cy: number };
  'npc:spawned':         { id: string; archetype: string };
  'npc:died':            { id: string };
  'debug:toggle':        undefined;
  // Phase 2
  'poi:discovered':      { type: string; worldX: number; worldY: number; label: string };
  // Phase 4 — God Powers
  /** Emitted by GodPowerSystem when the active tool changes. */
  'godpower:changed':    { power: string };
  /** Emitted by GodPowerSystem to request NPC spawning at world position. */
  'npc:spawn_requested': { archetype: string; worldX: number; worldY: number };
  // Phase 3 — NPC Intelligence
  /** Emitted by NPCScheduler when an NPC records a new memory. */
  'npc:memory_added':    { id: string; type: string };
  // Phase 4.3 — Day/Night + Weather
  /** Emitted by DayNightSystem on every phase boundary crossing. */
  'time:phase_changed':  { phase: 'dawn' | 'day' | 'dusk' | 'night' };
  /** Emitted by WeatherSystem when weather type transitions. */
  'weather:changed':     { type: string };
  // Phase 4 — Building System
  /** Emitted by BuildingSystem when a structure is placed. */
  'building:constructed': { type: string; factionId: string; factionName: string; worldX: number; worldY: number };
  // Phase 4 Sprint D — Combat System
  /** Emitted by CombatSystem on each attack exchange. */
  'combat:skirmish': { attackerFactionName: string; defenderFactionName: string; damage: number; worldX: number; worldY: number; defenderDied: boolean };
}
