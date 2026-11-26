/** Minimal change registry for the two app themes. */

let version = 0;
const listeners = new Set<() => void>();

export function getVersion(): number {
  return version;
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notify(): void {
  version += 1;
  for (const listener of [...listeners]) listener();
}
