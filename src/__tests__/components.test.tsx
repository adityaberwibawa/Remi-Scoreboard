import { fireEvent, render, screen } from '@testing-library/react-native';
import { AppButton } from '../components/AppButton';
import { RankBadge } from '../components/RankBadge';
import { SessionCard } from '../components/SessionCard';
import { StatusBanner } from '../components/StatusBanner';
import type { GameSession, Player } from '../types';

jest.mock('@expo/vector-icons', () => ({
  MaterialIcons: () => null,
}));

jest.mock('../store', () => ({
  useStore: (selector: (state: { players: Player[] }) => unknown) =>
    selector({ players: [
      { id: 'p1', name: 'Eko' },
      { id: 'p2', name: 'Dika' },
      { id: 'p3', name: 'Cak' },
      { id: 'p4', name: 'Kolong' },
    ] as Player[] }),
  playerName: (players: Player[], id: string) => players.find((p) => p.id === id)?.name ?? '-',
}));

function makeSession(rounds: GameSession['rounds']): GameSession {
  return {
    id: 's1',
    title: 'Game #1',
    createdAt: '2026-12-19T00:00:00.000Z',
    status: 'ongoing',
    rules: { targetScoreEnabled: false, targetScore: 0 },
    participants: [
      { playerId: 'p1', isActive: true, seatOrder: 1, isDealer: false },
      { playerId: 'p2', isActive: true, seatOrder: 2, isDealer: false },
      { playerId: 'p3', isActive: true, seatOrder: 3, isDealer: false },
      { playerId: 'p4', isActive: true, seatOrder: 4, isDealer: false },
    ],
    rounds,
    groups: [],
    winnerPlayerId: undefined,
  };
}

describe('AppButton', () => {
  it('render label sebagai tombol dengan hint alasan saat disabled', async () => {
    await render(
      <AppButton label="Mulai Permainan" disabled disabledReason="Pilih minimal 2 pemain." onPress={() => undefined} />,
    );
    const btn = screen.getByRole('button', { name: 'Mulai Permainan' });
    expect(btn).toBeTruthy();
    expect(btn.props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('menampilkan label proses dan state busy saat loading', async () => {
    await render(
      <AppButton label="Simpan" loading loadingLabel="Menyimpan…" onPress={() => undefined} />,
    );
    const btn = screen.getByRole('button', { name: 'Simpan' });
    expect(btn.props.accessibilityState).toMatchObject({ disabled: true, busy: true });
    expect(screen.getByText('Menyimpan…')).toBeTruthy();
  });
});

describe('StatusBanner', () => {
  it('menampilkan pesan dan aksi', async () => {
    const onAction = jest.fn();
    await render(
      <StatusBanner tone="offline" text="Mode offline" actionLabel="Coba Lagi" onAction={onAction} />,
    );

    expect(screen.getByText('Mode offline')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Coba Lagi' }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});

describe('RankBadge', () => {
  it('mengumumkan juara untuk peringkat 1', async () => {
    await render(<RankBadge rank={1} />);
    expect(screen.getByLabelText('Peringkat 1, juara')).toBeTruthy();
  });

  it('mengumumkan peringkat lain apa adanya', async () => {
    await render(<RankBadge rank={3} />);
    expect(screen.getByLabelText('Peringkat 3')).toBeTruthy();
  });
});

describe('SessionCard', () => {
  it('tidak menampilkan pemimpin saat belum ada skor', async () => {
    await render(<SessionCard session={makeSession([])} onOpen={() => undefined} />);
    expect(screen.queryByText('Eko memimpin (0)')).toBeNull();
  });
});
