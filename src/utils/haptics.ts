/**
 * Subtle native-style tactile feedback on supported devices (Android / Web Vibration API).
 * Automatically respects user reduced-motion preferences and fails silently when unsupported.
 */
export function triggerHaptic(style: 'light' | 'medium' = 'light'): void {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
  if (typeof navigator.vibrate !== 'function') return;

  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    navigator.vibrate(style === 'medium' ? 16 : 8);
  } catch {
    // Ignore vibration permission or browser restrictions
  }
}
