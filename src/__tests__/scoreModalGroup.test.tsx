import { fireEvent, render, screen } from '@testing-library/react-native';
import { EditRoundGroupModal } from '../components/EditRoundGroupModal';
import { ScoreModal, type ScoreModalPlayer } from '../components/ScoreModal';
import { suggestGroupLocation } from '../location/groupLocation';
import type { Player, RoundGroup } from '../types';

const mockIso = new Date(2026, 11, 28, 19, 30).toISOString();
const oldIso = new Date(2026, 11, 27, 10, 0).toISOString();

jest.mock('@expo/vector-icons', () => ({ MaterialIcons: () => null }));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('../location/groupLocation', () => ({
  suggestGroupLocation: jest.fn(),
  locateCurrentGroupLocation: jest.fn(),
}));

jest.mock('../components/RoundTimeField', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { Pressable, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  const { formatPlayedAtId } = jest.requireActual<typeof import('../roundGroup')>('../roundGroup');
  return {
    __esModule: true,
    RoundTimeField: ({
      value,
      onChange,
    }: {
      value: string | null;
      onChange: (iso: string) => void;
    }) =>
      React.createElement(
        Pressable,
        {
          accessibilityRole: 'button',
          accessibilityLabel: 'mock-time',
          onPress: () => onChange(mockIso),
        },
        React.createElement(Text, null, formatPlayedAtId(value) || 'Atur waktu'),
      ),
  };
});

const mockedSuggest = jest.mocked(suggestGroupLocation);

function makePlayer(id: string, name: string): Player {
  return {
    id,
    name,
    avatar: { type: 'initials', colorStyle: 'emerald' },
    suit: '♠',
    gamesPlayed: 0,
    wins: 0,
    isDealer: false,
    createdAt: '2026-12-28T00:00:00.000Z',
  };
}

const PLAYERS: ScoreModalPlayer[] = [{ player: makePlayer('a', 'Ani'), total: 0, initial: 0 }];

const ACTIVE_GROUP: RoundGroup = {
  groupNumber: 1,
  playedAt: null,
  location: { label: 'Rumah Andi', latitude: -7.9, longitude: 112.6 },
};

beforeEach(() => {
  jest.clearAllMocks();
  mockedSuggest.mockResolvedValue(null);
});

describe('ScoreModal babak', () => {
  it('mode edit ronde menyembunyikan kontrol babak dan memanggil onSave satu argumen', async () => {
    const onSave = jest.fn();
    await render(
      <ScoreModal
        title="Ubah Skor"
        subtitle="Ronde 1"
        players={PLAYERS}
        saveLabel="Simpan Perubahan"
        onSave={onSave}
        onClose={() => undefined}
      />,
    );

    expect(screen.queryByText('Mulai babak baru')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Simpan Perubahan' }));

    expect(onSave).toHaveBeenCalledWith({ a: 0 });
    expect(onSave.mock.calls[0]).toHaveLength(1);
  });

  it('ronde baru dengan babak aktif hanya mengirim newGroup setelah Mulai babak baru', async () => {
    const onSave = jest.fn();
    await render(
      <ScoreModal
        title="Input Skor Ronde 2"
        subtitle="Ronde 2 • Babak 1"
        players={PLAYERS}
        saveLabel="Simpan Skor Ronde"
        onSave={onSave}
        onClose={() => undefined}
        nextGroupNumber={2}
        activeGroup={ACTIVE_GROUP}
        previousLocation={ACTIVE_GROUP.location}
      />,
    );

    expect(screen.getByText('Babak 1')).toBeTruthy();
    expect(screen.getByText('Rumah Andi')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Simpan Skor Ronde' }));
    expect(onSave.mock.calls[0][0]).toEqual({ a: 0 });
    expect(onSave.mock.calls[0][1]).toBeUndefined();

    onSave.mockClear();
    await fireEvent.press(screen.getByRole('button', { name: 'Mulai babak baru' }));
    expect(screen.getByText('Babak 2')).toBeTruthy();
    expect(screen.getByText('Batalkan babak baru')).toBeTruthy();
    expect(mockedSuggest).toHaveBeenCalledWith(ACTIVE_GROUP.location);

    await fireEvent.press(screen.getByLabelText('mock-time'));
    await fireEvent.press(screen.getByRole('button', { name: 'Tambah skor Ani 5 poin' }));
    await fireEvent.changeText(screen.getByLabelText('Lokasi babak'), 'Rumah Budi');
    await fireEvent.press(screen.getByRole('button', { name: 'Simpan Skor Ronde' }));

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0]).toEqual({ a: 5 });
    expect(onSave.mock.calls[0][1]).toEqual({
      playedAt: mockIso,
      location: { label: 'Rumah Budi' },
    });
  });

  it('menampilkan field Babak 1 langsung saat belum ada babak', async () => {
    const onSave = jest.fn();
    await render(
      <ScoreModal
        title="Input Skor Ronde 1"
        subtitle="Ronde 1 • Babak 1"
        players={PLAYERS}
        saveLabel="Simpan Skor Ronde"
        onSave={onSave}
        onClose={() => undefined}
        nextGroupNumber={1}
        activeGroup={null}
        previousLocation={null}
      />,
    );

    expect(screen.getByText('Babak 1')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Mulai babak baru' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Batalkan babak baru' })).toBeNull();

    await fireEvent.changeText(screen.getByLabelText('Lokasi babak'), 'Rumah Budi');
    await fireEvent.press(screen.getByRole('button', { name: 'Simpan Skor Ronde' }));

    expect(onSave).toHaveBeenCalledTimes(1);
    const group = onSave.mock.calls[0][1];
    expect(group).toEqual({
      playedAt: expect.any(String),
      location: { label: 'Rumah Budi' },
    });
    expect(Number.isFinite(new Date(group.playedAt).getTime())).toBe(true);
  });
});

describe('EditRoundGroupModal', () => {
  it('menampilkan data lama dan meneruskan metadata yang diedit', async () => {
    const onSave = jest.fn();
    const group: RoundGroup = {
      groupNumber: 2,
      playedAt: oldIso,
      location: { label: 'Rumah Andi', latitude: -7.9, longitude: 112.6 },
    };
    await render(
      <EditRoundGroupModal group={group} onSave={onSave} onClose={() => undefined} />,
    );

    expect(screen.getByText('Ubah Babak 2')).toBeTruthy();
    expect(screen.getByText('27 Des 2026, 10.00')).toBeTruthy();
    expect(screen.getByLabelText('Lokasi babak').props.value).toBe('Rumah Andi');
    expect(mockedSuggest).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByLabelText('mock-time'));
    await fireEvent.changeText(screen.getByLabelText('Lokasi babak'), 'Rumah Baru');
    await fireEvent.press(screen.getByRole('button', { name: 'Simpan Info' }));

    expect(onSave).toHaveBeenCalledWith({
      playedAt: mockIso,
      location: { label: 'Rumah Baru' },
    });
  });

  it('menampilkan tombol hapus babak dan memanggil onDelete', async () => {
    const onDelete = jest.fn();
    const group: RoundGroup = { groupNumber: 2, playedAt: null, location: null };
    await render(
      <EditRoundGroupModal
        group={group}
        onSave={jest.fn()}
        onClose={jest.fn()}
        onDelete={onDelete}
      />,
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Hapus Babak 2' }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });
});
