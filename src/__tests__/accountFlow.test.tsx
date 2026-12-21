import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import AccountScreen from '../app/(tabs)/account';
import SignInScreen from '../app/(public)/sign-in';
import { unregisterPushForCurrentUser } from '../notifications/registration';

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: jest.fn(() => true),
  },
}));

jest.mock('@expo/vector-icons', () => ({
  MaterialIcons: () => null,
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const mockNetwork = { value: 'online' as 'online' | 'offline' };
jest.mock('../hooks/useNetworkStatus', () => ({
  useNetworkStatus: () => mockNetwork.value,
}));

const mockAuth: {
  configured: boolean;
  status: 'loading' | 'signedOut' | 'signedIn';
  user: { email?: string; user_metadata?: { name?: string } } | null;
  signIn: jest.Mock;
  signUp: jest.Mock;
  signOut: jest.Mock;
} = {
  configured: true,
  status: 'signedOut',
  user: null,
  signIn: jest.fn(async () => undefined),
  signUp: jest.fn(async () => false),
  signOut: jest.fn(async () => undefined),
};

jest.mock('../auth/AuthContext', () => ({
  useAuthSession: () => mockAuth,
  getDisplayName: (user: { email?: string; user_metadata?: { name?: string } } | null) =>
    user?.user_metadata?.name?.trim() || user?.email || 'Akun',
}));

jest.mock('../notifications/registration', () => ({
  unregisterPushForCurrentUser: jest.fn(async () => undefined),
}));

const mockNotificationState = {
  pushStatus: { kind: 'idle' } as { kind: string; deviceId?: string },
  resetNotificationState: jest.fn(),
};
jest.mock('../notifications/store', () => ({
  useNotificationStore: (selector: (s: typeof mockNotificationState) => unknown) =>
    selector(mockNotificationState),
}));

const mockStore = {
  players: [{ id: 'p1', name: 'Budi' }],
  sessions: [],
  applySnapshot: jest.fn(async () => null),
};
jest.mock('../store', () => ({
  useStore: (selector: (s: typeof mockStore) => unknown) => selector(mockStore),
}));

const mockRouter = jest.mocked(router);

beforeEach(() => {
  jest.clearAllMocks();
  mockNetwork.value = 'online';
  mockAuth.configured = true;
  mockAuth.status = 'signedOut';
  mockAuth.user = null;
  mockAuth.signIn.mockResolvedValue(undefined);
  mockAuth.signUp.mockResolvedValue(false);
  mockAuth.signOut.mockResolvedValue(undefined);
  mockRouter.canGoBack.mockReturnValue(true);
});

describe('SignInScreen', () => {
  it('kembali ke layar sebelumnya setelah masuk berhasil', async () => {
    await render(<SignInScreen />);

    await fireEvent.changeText(screen.getByLabelText('Email akun'), 'budi@example.com');
    await fireEvent.changeText(screen.getByLabelText('Kata sandi akun'), 'rahasia123');
    await fireEvent.press(screen.getByRole('button', { name: 'Masuk' }));

    await waitFor(() => expect(mockAuth.signIn).toHaveBeenCalledWith('budi@example.com', 'rahasia123'));
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('langsung ke tab Akun setelah masuk bila tidak ada riwayat', async () => {
    mockRouter.canGoBack.mockReturnValue(false);
    await render(<SignInScreen />);

    await fireEvent.changeText(screen.getByLabelText('Email akun'), 'budi@example.com');
    await fireEvent.changeText(screen.getByLabelText('Kata sandi akun'), 'rahasia123');
    await fireEvent.press(screen.getByRole('button', { name: 'Masuk' }));

    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)/account'));
    expect(mockRouter.back).not.toHaveBeenCalled();
  });

  it('kembali ke Akun setelah daftar langsung membentuk sesi', async () => {
    mockAuth.signUp.mockResolvedValue(false);
    await render(<SignInScreen />);

    await fireEvent.press(screen.getByRole('tab', { name: 'Daftar' }));
    await fireEvent.changeText(screen.getByLabelText('Nama akun'), 'Budi');
    await fireEvent.changeText(screen.getByLabelText('Email akun'), 'budi@example.com');
    await fireEvent.changeText(screen.getByLabelText('Kata sandi akun'), 'rahasia123');
    await fireEvent.press(screen.getByRole('button', { name: 'Daftar' }));

    await waitFor(() =>
      expect(mockAuth.signUp).toHaveBeenCalledWith('Budi', 'budi@example.com', 'rahasia123'),
    );
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
  });

  it('tetap di layar dan menampilkan pesan verifikasi bila email perlu dikonfirmasi', async () => {
    mockAuth.signUp.mockResolvedValue(true);
    await render(<SignInScreen />);

    await fireEvent.press(screen.getByRole('tab', { name: 'Daftar' }));
    await fireEvent.changeText(screen.getByLabelText('Nama akun'), 'Budi');
    await fireEvent.changeText(screen.getByLabelText('Email akun'), 'budi@example.com');
    await fireEvent.changeText(screen.getByLabelText('Kata sandi akun'), 'rahasia123');
    await fireEvent.press(screen.getByRole('button', { name: 'Daftar' }));

    await waitFor(() =>
      expect(screen.getByText(/Email verifikasi sudah dikirim/)).toBeTruthy(),
    );
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });
});

describe('AccountScreen', () => {
  it('menampilkan ajakan masuk dan membuka layar masuk lewat push', async () => {
    await render(<AccountScreen />);

    expect(screen.getByText(/Aplikasi tetap bisa dipakai tanpa akun/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Masuk atau Daftar' }));

    expect(mockRouter.push).toHaveBeenCalledWith('/sign-in');
  });

  it('menampilkan akun masuk dan logout tetap di aplikasi tanpa redirect', async () => {
    mockAuth.status = 'signedIn';
    mockAuth.user = { email: 'budi@example.com', user_metadata: { name: 'Budi' } };
    await render(<AccountScreen />);

    expect(screen.getByText('Budi')).toBeTruthy();
    expect(screen.getByText('budi@example.com')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Keluar dari Akun' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Keluar' }));

    await waitFor(() => expect(mockAuth.signOut).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(
        screen.getByText('Kamu sudah keluar. Data lokal tetap tersimpan di perangkat ini.'),
      ).toBeTruthy(),
    );
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(unregisterPushForCurrentUser).not.toHaveBeenCalled();
  });
});
