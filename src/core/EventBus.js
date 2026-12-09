// Core/EventBus — decouples simulation (combat rules) from presentation (effects, audio, UI).
// Listeners are registered per match and cleared on restart to avoid duplicated events.

export class EventBus {
  constructor() { this.map = new Map(); }

  on(type, fn) {
    if (!this.map.has(type)) this.map.set(type, new Set());
    this.map.get(type).add(fn);
    return () => this.map.get(type)?.delete(fn);
  }

  emit(type, payload) {
    const set = this.map.get(type);
    if (!set) return;
    for (const fn of set) fn(payload);
  }

  listenerCount(type) { return this.map.get(type)?.size ?? 0; }

  clear() { this.map.clear(); }
}
