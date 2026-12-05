/** A running rest between sets: when it ends, in epoch milliseconds. */
export type RestState = { endsAt: number } | null;

export function startRest(nowMs: number, sec: number): RestState {
  return { endsAt: nowMs + sec * 1000 };
}

export function extendRest(state: RestState, sec: number): RestState {
  return state && { endsAt: state.endsAt + sec * 1000 };
}

/** Whole seconds left, rounded up; 0 once over. */
export function remainingSec(state: RestState, nowMs: number): number {
  if (!state) return 0;
  return Math.max(0, Math.ceil((state.endsAt - nowMs) / 1000));
}
