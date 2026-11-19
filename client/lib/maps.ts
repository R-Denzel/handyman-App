type AuthTarget = { gm_authFailure?: () => void };
type AuthState = { listeners: Set<() => void>; failed: boolean; previous?: () => void; handler: () => void };
const authStates = new WeakMap<AuthTarget, AuthState>();

export function mapsKeyConfigured(value: string | undefined): boolean {
  const key = value?.trim();
  return !!key && !/(replace|placeholder|example|your[_ -]?(browser|api|google|maps|key)|xxxx)/i.test(key);
}

// Google reports project/key rejection through this callback, not necessarily
// through the loader promise. Share it across maps and preserve other listeners.
export function subscribeMapsAuthFailure(listener: () => void, target: AuthTarget = window): () => void {
  let state = authStates.get(target);
  if (!state) {
    const previous = target.gm_authFailure;
    const created: AuthState = { listeners: new Set(), failed: false, previous, handler: () => {} };
    created.handler = () => {
      created.failed = true;
      created.listeners.forEach(notify => notify());
      previous?.();
    };
    state = created;
    authStates.set(target, state);
    target.gm_authFailure = state.handler;
  }
  state.listeners.add(listener);
  if (state.failed) listener();
  return () => {
    state.listeners.delete(listener);
    if (!state.listeners.size && target.gm_authFailure === state.handler) {
      if (state.previous) target.gm_authFailure = state.previous;
      else delete target.gm_authFailure;
      authStates.delete(target);
    }
  };
}
