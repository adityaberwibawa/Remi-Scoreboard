export type PinRedirect = '/(auth)/unlock' | '/(tabs)' | null;

/** Guard rute hanya untuk kunci PIN lokal; akun Supabase tidak menjadi gerbang. */
export function resolvePinRedirect(
  segments: readonly string[],
  state: { hasPin: boolean; locked: boolean },
): PinRedirect {
  const screen = segments[1];
  if (state.hasPin && state.locked) {
    return screen === 'unlock' ? null : '/(auth)/unlock';
  }
  if (screen === 'unlock') return '/(tabs)';
  return null;
}
