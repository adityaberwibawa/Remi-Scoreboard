import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import UnlockScreen from '../app/(auth)/unlock';

const mockAuthState = {
  unlock: jest.fn(),
  unlockWithBiometric: jest.fn(),
  resetAppAuth: jest.fn(),
  biometricEnabled: false,
  failedAttempts: 0,
  lockUntil: null as number | null,
};

jest.mock('../auth/useAuth', () => ({
  useAuth: (selector: (s: typeof mockAuthState) => unknown) => selector(mockAuthState),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

jest.mock('@expo/vector-icons', () => ({
  MaterialIcons: () => null,
}));

async function typePin(digits: string) {
  for (const digit of digits) {
    await fireEvent.press(screen.getByRole('button', { name: `Angka ${digit}` }));
  }
}

beforeEach(() => {
  mockAuthState.unlock.mockReset();
  mockAuthState.unlock.mockResolvedValue(null);
  mockAuthState.unlockWithBiometric.mockReset();
  mockAuthState.resetAppAuth.mockReset();
  mockAuthState.biometricEnabled = false;
  mockAuthState.failedAttempts = 0;
  mockAuthState.lockUntil = null;
});

describe('UnlockScreen', () => {
  it('mengirim PIN otomatis setelah digit keenam', async () => {
    await render(<UnlockScreen />);
    expect(screen.getByLabelText('PIN 0 dari 6 digit terisi')).toBeTruthy();
    await typePin('123456');
    await waitFor(() => expect(mockAuthState.unlock).toHaveBeenCalledWith('123456'));
  });

  it('menghapus digit terakhir lewat tombol hapus', async () => {
    await render(<UnlockScreen />);
    await typePin('12');
    expect(screen.getByLabelText('PIN 2 dari 6 digit terisi')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Hapus digit terakhir' }));
    expect(screen.getByLabelText('PIN 1 dari 6 digit terisi')).toBeTruthy();
    await typePin('2345');
    expect(mockAuthState.unlock).not.toHaveBeenCalled();
    await typePin('6');
    await waitFor(() => expect(mockAuthState.unlock).toHaveBeenCalledWith('123456'));
  });

  it('menampilkan galat dan mengosongkan PIN bila PIN salah', async () => {
    mockAuthState.unlock.mockResolvedValueOnce('PIN salah. Sisa 4 percobaan sebelum dikunci.');
    await render(<UnlockScreen />);
    await typePin('111111');
    expect(await screen.findByText('PIN salah. Sisa 4 percobaan sebelum dikunci.')).toBeTruthy();
    expect(screen.getByLabelText('PIN 0 dari 6 digit terisi')).toBeTruthy();
  });

  it('menonaktifkan keypad saat terkunci', async () => {
    mockAuthState.failedAttempts = 5;
    mockAuthState.lockUntil = Date.now() + 30_000;
    await render(<UnlockScreen />);
    expect(screen.getByText(/Terkunci\. Coba lagi dalam \d+ detik\./)).toBeTruthy();
    const one = screen.getByRole('button', { name: 'Angka 1' });
    expect(one.props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(one);
    expect(mockAuthState.unlock).not.toHaveBeenCalled();
  });
});
