/**
 * Minimal version/listener registry for theme changes.
 *
 * Styles are no longer registered here: themed style values are getters that
 * read the active palette directly. The registry only tells React when that
 * palette has been swapped.
 */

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
  for (const listener of [...listeners]) {
    listener();
  }
}
