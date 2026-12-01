import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useProfileStore } from './store';

export function useProfileLifecycle() {
  useEffect(() => {
    useProfileStore.getState().markForeground();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        useProfileStore.getState().markForeground();
        return;
      }
      void useProfileStore.getState().flush();
    });
    return () => subscription.remove();
  }, []);
}
