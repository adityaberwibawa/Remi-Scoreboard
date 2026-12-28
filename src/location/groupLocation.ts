import * as Location from 'expo-location';
import { readGeofenceZone } from '../db';
import { MAX_LOCATION_LABEL_LENGTH, toRoundLocation } from '../roundGroup';
import type { GeofenceZone, RoundLocation } from '../types';
import { geofenceSnapshot, type GeoPoint } from './geo';
import { reverseGeocodeAddress } from './reverseGeocode';

const SUGGEST_POSITION_TIMEOUT_MS = 10000;
const CURRENT_POSITION_TIMEOUT_MS = 20000;

const PERMISSION_ERROR = 'Izin lokasi diperlukan untuk memakai lokasi saat ini.';
const GPS_ERROR = 'Gagal mengambil lokasi. Pastikan GPS aktif lalu coba lagi.';
const ADDRESS_ERROR = 'Alamat lokasi tidak ditemukan. Isi lokasi manual.';

export interface GroupLocationInput {
  point: GeoPoint | null;
  zone: Pick<GeofenceZone, 'name' | 'latitude' | 'longitude' | 'radius' | 'enabled'> | null;
  address: string;
  fallback: RoundLocation | null;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

export function pickGroupLocation(input: GroupLocationInput): RoundLocation | null {
  const { point, zone, fallback } = input;
  if (point && zone && zone.enabled && zone.name.trim()) {
    if (geofenceSnapshot(point, zone).inside) {
      return toRoundLocation({
        label: zone.name,
        latitude: point.latitude,
        longitude: point.longitude,
      });
    }
  }
  const address = input.address.trim();
  if (point && address) {
    return toRoundLocation({
      label: address.slice(0, MAX_LOCATION_LABEL_LENGTH),
      latitude: point.latitude,
      longitude: point.longitude,
    });
  }
  return toRoundLocation(fallback);
}

async function readZoneSafe(): Promise<GroupLocationInput['zone']> {
  try {
    return await readGeofenceZone();
  } catch {
    return null;
  }
}

async function resolveAddress(point: GeoPoint): Promise<string> {
  try {
    return await reverseGeocodeAddress(point);
  } catch {
    return '';
  }
}

export async function suggestGroupLocation(
  previous: RoundLocation | null,
): Promise<RoundLocation | null> {
  try {
    const permission = await Location.getForegroundPermissionsAsync();
    if (permission.status !== 'granted') return previous;
    const servicesEnabled = await Location.hasServicesEnabledAsync();
    if (!servicesEnabled) return previous;
    const current = await withTimeout(
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      SUGGEST_POSITION_TIMEOUT_MS,
    );
    const point = { latitude: current.coords.latitude, longitude: current.coords.longitude };
    const zone = await readZoneSafe();
    const address = await resolveAddress(point);
    return pickGroupLocation({ point, zone, address, fallback: previous });
  } catch {
    return previous;
  }
}

export async function locateCurrentGroupLocation(): Promise<
  { location: RoundLocation } | { error: string }
> {
  let permission: Location.LocationPermissionResponse;
  try {
    permission = await Location.getForegroundPermissionsAsync();
    if (permission.status !== 'granted') {
      permission = await Location.requestForegroundPermissionsAsync();
    }
  } catch {
    return { error: PERMISSION_ERROR };
  }
  if (permission.status !== 'granted' || permission.canAskAgain === false) {
    return { error: PERMISSION_ERROR };
  }
  try {
    const servicesEnabled = await Location.hasServicesEnabledAsync();
    if (!servicesEnabled) return { error: GPS_ERROR };
    const current = await withTimeout(
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      CURRENT_POSITION_TIMEOUT_MS,
    );
    const point = { latitude: current.coords.latitude, longitude: current.coords.longitude };
    const zone = await readZoneSafe();
    const address = await resolveAddress(point);
    const location = pickGroupLocation({ point, zone, address, fallback: null });
    if (!location) return { error: ADDRESS_ERROR };
    return { location };
  } catch {
    return { error: GPS_ERROR };
  }
}
