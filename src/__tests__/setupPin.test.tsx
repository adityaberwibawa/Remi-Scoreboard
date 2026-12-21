import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import SetupScreen from '../app/(auth)/setup';

const mockAuthState: {
  hasPin: boolean;
  setupPin: jest.Mock;
  changePin: jest.Mock;
} = {
  hasPin: false,
  setupPin: jest.fn(async () => null as string | null),
  changePin: jest.fn(async () => null as string | null),
};

jest.mock('../auth/useAuth', () => ({
  useAuth: (selector: (s: typeof mockAuthState) => unknown) => selector(mockAuthState),
}));

jest.mock('expo-router', () => ({
  router: {
    back: jest.fn(),
    dismissTo: jest.fn(),
  },
}));

jest.mock('@expo/vector-icons', () => ({
  MaterialIcons: () => null,
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const mockRouter = jest.mocked(router);

beforeEach(() => {
  jest.clearAllMocks();
  mockAuthState.hasPin = false;
  mockAuthState.setupPin.mockResolvedValue(null);
  mockAuthState.changePin.mockResolvedValue(null);
});

describe('SetupScreen', () => {
  it('mengatur PIN baru tanpa PIN saat ini lalu kembali ke Pengaturan', async () => {
    await render(<SetupScreen />);

    expect(screen.getByRole('header', { name: 'Atur PIN' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Kembali' })).toBeTruthy();
    expect(screen.queryByLabelText('PIN saat ini')).toBeNull();

    await fireEvent.changeText(screen.getByLabelText('PIN baru'), '123456');
    await fireEvent.changeText(screen.getByLabelText('Konfirmasi PIN'), '123456');
    await fireEvent.press(screen.getByRole('button', { name: 'Simpan PIN' }));

    await waitFor(() => expect(mockAuthState.setupPin).toHaveBeenCalledWith('123456'));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/settings');
  });

  it('mengubah PIN dengan meminta PIN saat ini lalu kembali ke Pengaturan', async () => {
    mockAuthState.hasPin = true;
    await render(<SetupScreen />);

    expect(screen.getByRole('header', { name: 'Ubah PIN' })).toBeTruthy();
    expect(screen.getByLabelText('PIN saat ini')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('PIN saat ini'), '111111');
    await fireEvent.changeText(screen.getByLabelText('PIN baru'), '654321');
    await fireEvent.changeText(screen.getByLabelText('Konfirmasi PIN'), '654321');
    await fireEvent.press(screen.getByRole('button', { name: 'Simpan PIN Baru' }));

    await waitFor(() =>
      expect(mockAuthState.changePin).toHaveBeenCalledWith('111111', '654321'),
    );
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/settings');
  });

  it('menampilkan error tanpa menyimpan bila konfirmasi PIN tidak sama', async () => {
    await render(<SetupScreen />);

    await fireEvent.changeText(screen.getByLabelText('PIN baru'), '123456');
    await fireEvent.changeText(screen.getByLabelText('Konfirmasi PIN'), '654321');
    await fireEvent.press(screen.getByRole('button', { name: 'Simpan PIN' }));

    expect(screen.getByText('Konfirmasi PIN tidak sama.')).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mockAuthState.setupPin).not.toHaveBeenCalled();
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
  });

  it('menampilkan error dari changePin dan mengembalikan tombol ke keadaan siap', async () => {
    mockAuthState.hasPin = true;
    mockAuthState.changePin.mockResolvedValue('PIN salah. Sisa 4 percobaan sebelum dikunci.');
    await render(<SetupScreen />);

    await fireEvent.changeText(screen.getByLabelText('PIN saat ini'), '111111');
    await fireEvent.changeText(screen.getByLabelText('PIN baru'), '654321');
    await fireEvent.changeText(screen.getByLabelText('Konfirmasi PIN'), '654321');
    await fireEvent.press(screen.getByRole('button', { name: 'Simpan PIN Baru' }));

    await waitFor(() =>
      expect(screen.getByText('PIN salah. Sisa 4 percobaan sebelum dikunci.')).toBeTruthy(),
    );
    const button = screen.getByRole('button', { name: 'Simpan PIN Baru' });
    expect(button.props.accessibilityState?.disabled).toBe(false);
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
  });
});
