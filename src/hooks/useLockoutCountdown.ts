import { useEffect, useState } from 'react';
import { remainingLockoutMs } from '../auth/pin';

/**
 * Sisa waktu kunci (ms) yang diperbarui tiap 500 ms selama lockout aktif.
 *
 * Interval berhenti sendiri begitu lockout habis (Task 03) agar tidak ada
 * timer yang terus berjalan selama layar unlock terbuka.
 */
export function useLockoutCountdown(lockUntil: number | null, initialNow: number): number {
  const [now, setNow] = useState(initialNow);

  useEffect(() => {
    if (!lockUntil) return;
    let timer: ReturnType<typeof setInterval> | null = null;
    const tick = () => {
      const current = Date.now();
      setNow(current);
      if (remainingLockoutMs(lockUntil, current) <= 0 && timer) {
        clearInterval(timer);
        timer = null;
      }
    };
    timer = setInterval(tick, 500);
    tick();
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [lockUntil]);

  return remainingLockoutMs(lockUntil, now);
}
