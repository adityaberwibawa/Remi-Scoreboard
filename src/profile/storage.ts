import AsyncStorage from '@react-native-async-storage/async-storage';
import { parseStoredProfile, PROFILE_STORAGE_KEY, type StoredProfile } from './model';

export async function loadStoredProfile(): Promise<StoredProfile | null> {
  const raw = await AsyncStorage.getItem(PROFILE_STORAGE_KEY);
  return parseStoredProfile(raw);
}

export async function saveStoredProfile(profile: StoredProfile): Promise<void> {
  await AsyncStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
}
