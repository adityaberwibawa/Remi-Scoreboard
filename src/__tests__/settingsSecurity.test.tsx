import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import SettingsScreen from '../app/settings';

const mockAuthState: {
  hasPin: boolean;
  biometricAvailable: boolean;
  biometricEnabled: boolean;
  setBioEnabled: jest.Mock;
  resetAppAuth: jest.Mock;
} = {
  hasPin: false,
  biometricAvailable: false,
  biometricEnabled: false,
  setBioEnabled: jest.fn(async () => undefined),
  resetAppAuth: jest.fn(async () => undefined),
};

jest.mock('../auth/useAuth', () => ({
  useAuth: (selector: (s: typeof mockAuthState) => unknown) => selector(mockAuthState),
}));

const mockSession = { configured: false, status: 'signedOut', user: null };
jest.mock('../auth/AuthContext', () => ({
  useAuthSession: () => mockSession,
}));

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    back: jest.fn(),
    replace: jest.fn(),
  },
}));

jest.mock('@expo/vector-icons', () => ({
  MaterialIcons: () => null,
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('../hooks/useNetworkStatus', () => ({
  useNetworkStatus: () => 'online',
}));

const mockUserState = {
  displayName: 'Budi',
  setDisplayName: jest.fn(() => null),
  defaultTargetScore: 21,
  setDefaultTargetScore: jest.fn(),
};
jest.mock('../userStore', () => ({
  MAX_DISPLAY_NAME_LENGTH: 24,
  useUserStore: (selector: (s: typeof mockUserState) => unknown) => selector(mockUserState),
}));

jest.mock('../notifications/registration', () => ({
  registerPushForCurrentUser: jest.fn(async () => ({ kind: 'idle' })),
  sendTestPushNotification: jest.fn(async () => ({ ok: true, sent: 1, failed: 0 })),
}));

const mockNotificationState = {
  pushStatus: { kind: 'idle' },
  lastNotification: null,
};
jest.mock('../notifications/store', () => ({
  useNotificationStore: (selector: (s: typeof mockNotificationState) => unknown) =>
    selector(mockNotificationState),
}));

const mockWeekly = {
  supported: true,
  enabled: false,
  setEnabled: jest.fn(async (_enabled: boolean) => undefined),
};
jest.mock('../notifications/weeklyReminder', () => ({
  WEEKLY_REMINDER_HOUR: 19,
  WEEKLY_REMINDER_MINUTE: 0,
  isWeeklyReminderSupported: () => mockWeekly.supported,
  getWeeklyReminderEnabledAsync: jest.fn(async () => mockWeekly.enabled),
  setWeeklyReminderEnabledAsync: (enabled: boolean) => mockWeekly.setEnabled(enabled),
}));

const mockRouter = jest.mocked(router);

beforeEach(() => {
  jest.clearAllMocks();
  mockAuthState.hasPin = false;
  mockAuthState.biometricAvailable = false;
  mockAuthState.biometricEnabled = false;
  mockAuthState.setBioEnabled.mockResolvedValue(undefined);
  mockAuthState.resetAppAuth.mockResolvedValue(undefined);
  mockWeekly.supported = true;
  mockWeekly.enabled = false;
  mockWeekly.setEnabled.mockResolvedValue(undefined);
});

describe('Kartu Keamanan di Pengaturan', () => {
  it('tanpa PIN hanya menawarkan Atur PIN dan biometrik nonaktif', async () => {
    await render(<SettingsScreen />);

    expect(screen.getByRole('button', { name: 'Atur PIN' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ubah PIN' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Hapus PIN' })).toBeNull();
    expect(screen.getByText(/atur PIN dulu/i)).toBeTruthy();

    const toggle = screen.getByLabelText('Aktifkan biometrik');
    expect(toggle.props.disabled).toBe(true);

    await fireEvent.press(screen.getByRole('button', { name: 'Atur PIN' }));
    expect(mockRouter.push).toHaveBeenCalledWith('/(auth)/setup');
  });

  it('dengan PIN bisa membuka layar Ubah PIN', async () => {
    mockAuthState.hasPin = true;
    await render(<SettingsScreen />);

    await fireEvent.press(screen.getByRole('button', { name: 'Ubah PIN' }));

    expect(mockRouter.push).toHaveBeenCalledWith('/(auth)/setup');
  });

  it('menghapus PIN setelah konfirmasi dan menampilkan notice', async () => {
    mockAuthState.hasPin = true;
    await render(<SettingsScreen />);

    await fireEvent.press(screen.getByRole('button', { name: 'Hapus PIN' }));
    expect(screen.getByText('Hapus PIN?')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Hapus' }));

    await waitFor(() => expect(mockAuthState.resetAppAuth).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByText(/PIN dinonaktifkan/)).toBeTruthy());
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  it('mengaktifkan biometrik saat PIN aktif dan hardware tersedia', async () => {
    mockAuthState.hasPin = true;
    mockAuthState.biometricAvailable = true;
    await render(<SettingsScreen />);

    const toggle = screen.getByLabelText('Aktifkan biometrik');
    expect(toggle.props.disabled).toBe(false);

    await fireEvent(toggle, 'valueChange', true);

    await waitFor(() => expect(mockAuthState.setBioEnabled).toHaveBeenCalledWith(true));
  });

  it('menonaktifkan switch biometrik bila hardware tidak mendukung', async () => {
    mockAuthState.hasPin = true;
    mockAuthState.biometricAvailable = false;
    await render(<SettingsScreen />);

    expect(screen.getByText('Perangkat ini tidak mendukung biometrik.')).toBeTruthy();
    const toggle = screen.getByLabelText('Aktifkan biometrik');
    expect(toggle.props.disabled).toBe(true);
  });
});

describe('Pengingat Malam Minggu di Pengaturan', () => {
  it('mengaktifkan pengingat lewat switch', async () => {
    await render(<SettingsScreen />);

    const toggle = screen.getByLabelText('Aktifkan pengingat Malam Minggu');
    expect(toggle.props.value).toBe(false);

    await fireEvent(toggle, 'valueChange', true);

    await waitFor(() => expect(mockWeekly.setEnabled).toHaveBeenCalledWith(true));
    await waitFor(() =>
      expect(screen.getByText(/Pengingat Malam Minggu aktif/)).toBeTruthy(),
    );
  });

  it('menampilkan error bila izin notifikasi ditolak', async () => {
    mockWeekly.setEnabled.mockRejectedValue(
      new Error('Izin notifikasi ditolak. Aktifkan dari pengaturan perangkat.'),
    );
    await render(<SettingsScreen />);

    await fireEvent(
      screen.getByLabelText('Aktifkan pengingat Malam Minggu'),
      'valueChange',
      true,
    );

    await waitFor(() =>
      expect(
        screen.getByText('Izin notifikasi ditolak. Aktifkan dari pengaturan perangkat.'),
      ).toBeTruthy(),
    );
  });
});
