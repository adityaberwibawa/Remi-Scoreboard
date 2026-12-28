import * as Location from 'expo-location';
import { readGeofenceZone } from '../../db';
import {
  locateCurrentGroupLocation,
  pickGroupLocation,
  suggestGroupLocation,
} from '../groupLocation';
import { reverseGeocodeAddress } from '../reverseGeocode';

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 1 },
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  hasServicesEnabledAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));

jest.mock('../../db', () => ({
  readGeofenceZone: jest.fn(),
}));

jest.mock('../reverseGeocode', () => ({
  reverseGeocodeAddress: jest.fn(),
}));

const mockedGetPermission = jest.mocked(Location.getForegroundPermissionsAsync);
const mockedRequestPermission = jest.mocked(Location.requestForegroundPermissionsAsync);
const mockedServicesEnabled = jest.mocked(Location.hasServicesEnabledAsync);
const mockedGetPosition = jest.mocked(Location.getCurrentPositionAsync);
const mockedReadZone = jest.mocked(readGeofenceZone);
const mockedReverseGeocode = jest.mocked(reverseGeocodeAddress);

const PREVIOUS = { label: 'Rumah Sebelumnya', latitude: -7.9, longitude: 112.6 };

function permission(status: 'granted' | 'denied', canAskAgain = true) {
  return { status, granted: status === 'granted', canAskAgain } as never;
}

function position(latitude: number, longitude: number) {
  return { coords: { latitude, longitude } } as never;
}

describe('pickGroupLocation', () => {
  it('memakai nama area aktif dan koordinat posisi saat ini di dalam area', () => {
    const result = pickGroupLocation({
      point: { latitude: -7.901, longitude: 112.601 },
      zone: {
        name: 'Area Bermain',
        latitude: -7.9,
        longitude: 112.6,
        radius: 500,
        enabled: true,
      },
      address: 'Jl. Mawar',
      fallback: PREVIOUS,
    });
    expect(result).toEqual({
      label: 'Area Bermain',
      latitude: -7.901,
      longitude: 112.601,
    });
  });

  it('memakai alamat di luar area', () => {
    const result = pickGroupLocation({
      point: { latitude: -7.9, longitude: 112.6 },
      zone: {
        name: 'Area Jauh',
        latitude: -6.2,
        longitude: 106.8,
        radius: 500,
        enabled: true,
      },
      address: 'Jl. Mawar No. 1',
      fallback: PREVIOUS,
    });
    expect(result).toEqual({
      label: 'Jl. Mawar No. 1',
      latitude: -7.9,
      longitude: 112.6,
    });
  });

  it('mengabaikan area nonaktif dan memakai alamat', () => {
    const result = pickGroupLocation({
      point: { latitude: -7.9, longitude: 112.6 },
      zone: {
        name: 'Area Nonaktif',
        latitude: -7.9,
        longitude: 112.6,
        radius: 500,
        enabled: false,
      },
      address: 'Jl. Melati',
      fallback: PREVIOUS,
    });
    expect(result).toEqual({ label: 'Jl. Melati', latitude: -7.9, longitude: 112.6 });
  });

  it('memakai fallback yang dinormalisasi bila tidak ada data lain', () => {
    const result = pickGroupLocation({
      point: null,
      zone: null,
      address: '   ',
      fallback: { label: '  Rumah Lama ', latitude: -7.9 },
    });
    expect(result).toEqual({ label: 'Rumah Lama' });
    expect(
      pickGroupLocation({ point: null, zone: null, address: '', fallback: null }),
    ).toBeNull();
  });
});

describe('suggestGroupLocation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedGetPermission.mockResolvedValue(permission('granted'));
    mockedRequestPermission.mockResolvedValue(permission('granted'));
    mockedServicesEnabled.mockResolvedValue(true);
    mockedGetPosition.mockResolvedValue(position(-7.9, 112.6));
    mockedReadZone.mockResolvedValue(null);
    mockedReverseGeocode.mockResolvedValue('');
  });

  it('tidak meminta izin dan mengembalikan previous bila izin belum granted', async () => {
    mockedGetPermission.mockResolvedValue(permission('denied'));

    await expect(suggestGroupLocation(PREVIOUS)).resolves.toBe(PREVIOUS);
    expect(mockedGetPosition).not.toHaveBeenCalled();
    expect(mockedRequestPermission).not.toHaveBeenCalled();
    expect(mockedReverseGeocode).not.toHaveBeenCalled();
  });

  it('mengembalikan previous bila GPS gagal', async () => {
    mockedGetPosition.mockRejectedValue(new Error('gps mati'));

    await expect(suggestGroupLocation(PREVIOUS)).resolves.toBe(PREVIOUS);
    expect(mockedRequestPermission).not.toHaveBeenCalled();
  });

  it('memakai alamat hasil geocode saat izin granted', async () => {
    mockedReverseGeocode.mockResolvedValue('Jl. Kenanga');

    await expect(suggestGroupLocation(PREVIOUS)).resolves.toEqual({
      label: 'Jl. Kenanga',
      latitude: -7.9,
      longitude: 112.6,
    });
    expect(mockedRequestPermission).not.toHaveBeenCalled();
  });

  it('tetap jalan saat pembacaan area gagal', async () => {
    mockedReadZone.mockRejectedValue(new Error('db'));
    mockedReverseGeocode.mockResolvedValue('Jl. Kenanga');

    await expect(suggestGroupLocation(null)).resolves.toEqual({
      label: 'Jl. Kenanga',
      latitude: -7.9,
      longitude: 112.6,
    });
  });
});

describe('locateCurrentGroupLocation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedGetPermission.mockResolvedValue(permission('granted'));
    mockedRequestPermission.mockResolvedValue(permission('granted'));
    mockedServicesEnabled.mockResolvedValue(true);
    mockedGetPosition.mockResolvedValue(position(-7.901, 112.601));
    mockedReadZone.mockResolvedValue(null);
    mockedReverseGeocode.mockResolvedValue('Jl. Mawar');
  });

  it('meminta izin bila belum granted dan mengembalikan lokasi', async () => {
    mockedGetPermission.mockResolvedValue(permission('denied'));

    const result = await locateCurrentGroupLocation();

    expect(mockedRequestPermission).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      location: { label: 'Jl. Mawar', latitude: -7.901, longitude: 112.601 },
    });
  });

  it('mengembalikan error izin bila permintaan ditolak', async () => {
    mockedGetPermission.mockResolvedValue(permission('denied'));
    mockedRequestPermission.mockResolvedValue(permission('denied', false));

    const result = await locateCurrentGroupLocation();

    expect(result).toEqual({
      error: 'Izin lokasi diperlukan untuk memakai lokasi saat ini.',
    });
    expect(mockedGetPosition).not.toHaveBeenCalled();
  });

  it('mengembalikan error alamat bila di luar area dan alamat kosong', async () => {
    mockedReverseGeocode.mockResolvedValue('');

    const result = await locateCurrentGroupLocation();

    expect(result).toEqual({ error: 'Alamat lokasi tidak ditemukan. Isi lokasi manual.' });
  });

  it('mengembalikan error GPS bila layanan lokasi mati', async () => {
    mockedServicesEnabled.mockResolvedValue(false);

    const result = await locateCurrentGroupLocation();

    expect(result).toEqual({
      error: 'Gagal mengambil lokasi. Pastikan GPS aktif lalu coba lagi.',
    });
  });

  it('memakai nama area saat posisi di dalam area aktif', async () => {
    mockedReadZone.mockResolvedValue({
      name: 'Area Bermain',
      latitude: -7.9,
      longitude: 112.6,
      radius: 500,
      enabled: true,
      updatedAt: '2026-12-28T00:00:00.000Z',
    });

    const result = await locateCurrentGroupLocation();

    expect(result).toEqual({
      location: { label: 'Area Bermain', latitude: -7.901, longitude: 112.601 },
    });
  });
});
