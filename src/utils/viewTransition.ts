export type ViewTransitionKind = 'tab' | 'zoom-in' | 'zoom-out' | 'theme';

/**
 * Executes a view state update immediately on the next frame without blocking
 * the main thread with synchronous flushSync or full-viewport GPU snapshots.
 */
export function runViewTransition(
  update: () => void,
  _kind: ViewTransitionKind = 'tab'
): void {
  update();
}
