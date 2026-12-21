import * as LocalAuthentication from 'expo-local-authentication';
import * as cryptoPin from '../auth/cryptoPin';
import * as storage from '../auth/storage';
import { useAuth } from '../auth/useAuth';

jest.mock('../auth/storage', () => ({
  hasPinSetup: jest.fn(),
  isBiometricEnabled: jest.fn(),
  loadThrottle: jest.fn(),
  loadPinCredentials: jest.fn(),
  savePinCredentials: jest.fn(),
  saveThrottle: jest.fn(),
  clearAuthStorage: jest.fn(),
  setBiometricEnabled: jest.fn(),
}));

jest.mock('../auth/cryptoPin', () => ({
  generateSalt: jest.fn(),
  hashPin: jest.fn(),
  verifyPin: jest.fn(),
}));

jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: jest.fn(),
  isEnrolledAsync: jest.fn(),
  authenticateAsync: jest.fn(),
}));

const hasPinSetup = jest.mocked(storage.hasPinSetup);
const isBiometricEnabled = jest.mocked(storage.isBiometricEnabled);
const loadThrottle = jest.mocked(storage.loadThrottle);
const loadPinCredentials = jest.mocked(storage.loadPinCredentials);
const savePinCredentials = jest.mocked(storage.savePinCredentials);
const saveThrottle = jest.mocked(storage.saveThrottle);
const clearAuthStorage = jest.mocked(storage.clearAuthStorage);
const setBiometricEnabled = jest.mocked(storage.setBiometricEnabled);
const generateSalt = jest.mocked(cryptoPin.generateSalt);
const hashPin = jest.mocked(cryptoPin.hashPin);
const verifyPin = jest.mocked(cryptoPin.verifyPin);
const hasHardware = jest.mocked(LocalAuthentication.hasHardwareAsync);
const isEnrolled = jest.mocked(LocalAuthentication.isEnrolledAsync);
const authenticate = jest.mocked(LocalAuthentication.authenticateAsync);

beforeEach(() => {
  jest.clearAllMocks();
  useAuth.setState({
    initialized: false,
    hasPin: false,
    locked: true,
    biometricAvailable: false,
    biometricEnabled: false,
    failedAttempts: 0,
    lockUntil: null,
    lastBackgroundAt: null,
  });

  hasPinSetup.mockResolvedValue(false);
  isBiometricEnabled.mockResolvedValue(false);
  loadThrottle.mockResolvedValue({ failed: 0, lockUntil: null });
  loadPinCredentials.mockResolvedValue({ hash: 'salt-1:123456', salt: 'salt-1' });
  savePinCredentials.mockResolvedValue(undefined);
  saveThrottle.mockResolvedValue(undefined);
  clearAuthStorage.mockResolvedValue(undefined);
  setBiometricEnabled.mockResolvedValue(undefined);
  generateSalt.mockResolvedValue('salt-1');
  hashPin.mockImplementation(async (pin, salt) => `${salt}:${pin}`);
  verifyPin.mockImplementation(async (pin, salt, hash) => hash === `${salt}:${pin}`);
  hasHardware.mockResolvedValue(true);
  isEnrolled.mockResolvedValue(true);
  authenticate.mockResolvedValue({
    success: true,
  } as Awaited<ReturnType<typeof LocalAuthentication.authenticateAsync>>);
});

describe('init', () => {
  it('membuka aplikasi tanpa PIN dan mematikan biometrik', async () => {
    isBiometricEnabled.mockResolvedValue(true);

    await useAuth.getState().init();

    expect(useAuth.getState()).toMatchObject({
      initialized: true,
      hasPin: false,
      locked: false,
      biometricAvailable: true,
      biometricEnabled: false,
    });
  });

  it('mengunci saat PIN tersimpan dan biometrik aktif tersedia', async () => {
    hasPinSetup.mockResolvedValue(true);
    isBiometricEnabled.mockResolvedValue(true);

    await useAuth.getState().init();

    expect(useAuth.getState()).toMatchObject({
      hasPin: true,
      locked: true,
      biometricEnabled: true,
    });
  });
});

describe('setupPin', () => {
  it('menyimpan hash, mengosongkan throttle, dan menonaktifkan biometrik', async () => {
    useAuth.setState({ lastBackgroundAt: 123 });

    const error = await useAuth.getState().setupPin('123456');

    expect(error).toBeNull();
    expect(savePinCredentials).toHaveBeenCalledWith('salt-1:123456', 'salt-1');
    expect(saveThrottle).toHaveBeenCalledWith(0, null);
    expect(setBiometricEnabled).toHaveBeenCalledWith(false);
    expect(useAuth.getState()).toMatchObject({
      hasPin: true,
      locked: false,
      biometricEnabled: false,
      failedAttempts: 0,
      lockUntil: null,
      lastBackgroundAt: null,
    });
  });
});

describe('changePin', () => {
  beforeEach(() => {
    useAuth.setState({
      hasPin: true,
      locked: false,
      biometricAvailable: true,
      biometricEnabled: true,
      initialized: true,
    });
  });

  it('menolak PIN saat ini yang salah tanpa menimpa kredensial', async () => {
    const error = await useAuth.getState().changePin('000000', '654321');

    expect(error).toMatch(/salah/i);
    expect(savePinCredentials).not.toHaveBeenCalled();
    expect(saveThrottle).toHaveBeenCalledWith(1, null);
    expect(useAuth.getState()).toMatchObject({ failedAttempts: 1, lockUntil: null });
  });

  it('mengunci setelah lima percobaan salah lalu menolak percobaan berikutnya', async () => {
    for (let i = 0; i < 5; i += 1) {
      await useAuth.getState().changePin('000000', '654321');
    }

    expect(useAuth.getState().failedAttempts).toBe(5);
    expect(useAuth.getState().lockUntil).not.toBeNull();
    expect(useAuth.getState().locked).toBe(true);

    const error = await useAuth.getState().changePin('123456', '654321');
    expect(error).toMatch(/terkunci/i);
    expect(verifyPin).toHaveBeenCalledTimes(5);
    expect(savePinCredentials).not.toHaveBeenCalled();
  });

  it('menyimpan hash baru dan mempertahankan biometrik saat PIN saat ini benar', async () => {
    generateSalt.mockResolvedValue('salt-2');

    const error = await useAuth.getState().changePin('123456', '654321');

    expect(error).toBeNull();
    expect(savePinCredentials).toHaveBeenCalledWith('salt-2:654321', 'salt-2');
    expect(saveThrottle).toHaveBeenCalledWith(0, null);
    expect(useAuth.getState()).toMatchObject({
      hasPin: true,
      locked: false,
      biometricEnabled: true,
      failedAttempts: 0,
      lockUntil: null,
      lastBackgroundAt: null,
    });
  });
});

describe('biometrik', () => {
  it('hanya mengaktifkan biometrik bila PIN aktif dan hardware tersedia', async () => {
    useAuth.setState({ hasPin: false, biometricAvailable: true });
    await useAuth.getState().setBioEnabled(true);
    expect(setBiometricEnabled).toHaveBeenLastCalledWith(false);
    expect(useAuth.getState().biometricEnabled).toBe(false);

    useAuth.setState({ hasPin: true, biometricAvailable: false });
    await useAuth.getState().setBioEnabled(true);
    expect(setBiometricEnabled).toHaveBeenLastCalledWith(false);
    expect(useAuth.getState().biometricEnabled).toBe(false);

    useAuth.setState({ hasPin: true, biometricAvailable: true });
    await useAuth.getState().setBioEnabled(true);
    expect(setBiometricEnabled).toHaveBeenLastCalledWith(true);
    expect(useAuth.getState().biometricEnabled).toBe(true);
  });

  it('menolak unlock biometrik bila PIN tidak aktif', async () => {
    useAuth.setState({ hasPin: false, locked: true, biometricEnabled: true });

    const error = await useAuth.getState().unlockWithBiometric();

    expect(error).toMatch(/belum aktif/i);
    expect(authenticate).not.toHaveBeenCalled();
  });
});

describe('resetAppAuth', () => {
  it('menghapus semua kredensial dan state kunci lokal', async () => {
    useAuth.setState({
      hasPin: true,
      locked: true,
      biometricAvailable: true,
      biometricEnabled: true,
      failedAttempts: 5,
      lockUntil: Date.now() + 30_000,
      lastBackgroundAt: 123,
    });

    await useAuth.getState().resetAppAuth();

    expect(clearAuthStorage).toHaveBeenCalledTimes(1);
    expect(useAuth.getState()).toMatchObject({
      hasPin: false,
      locked: false,
      biometricEnabled: false,
      failedAttempts: 0,
      lockUntil: null,
      lastBackgroundAt: null,
    });
  });
});
