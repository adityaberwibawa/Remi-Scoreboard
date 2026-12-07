/**
 * Satu langganan AppState untuk seluruh aplikasi:
 * - `active`     → catat waktu aktif, cek auto-lock, segarkan data dari SQLite.
 * - `background` → tandai waktu background agar PIN bisa terkunci otomatis.
 *
 * Listener dilepas saat komponen pemakai unmount supaya tidak bocor.
 */
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '../auth/useAuth';
import { usePreferences } from '../preferences/store';
import { useStore } from '../store';

export function useAppLifecycle(): void {
  const loadAll = useStore((s) => s.loadAll);
  const markBackground = useAuth((s) => s.markBackground);
  const checkAutoLock = useAuth((s) => s.checkAutoLock);
  const markActive = usePreferences((s) => s.markActive);
  const autoLockEnabled = usePreferences((s) => s.autoLockEnabled);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        if (autoLockEnabled) markBackground();
        return;
      }
      if (state === 'active') {
        markActive(new Date().toISOString());
        if (autoLockEnabled) checkAutoLock();
        // Data bisa berubah saat aplikasi di latar belakang (mis. restore cloud),
        // jadi muat ulang agar UI kembali konsisten.
        loadAll().catch(() => undefined);
      }
    });

    return () => subscription.remove();
  }, [autoLockEnabled, checkAutoLock, loadAll, markActive, markBackground]);
}
