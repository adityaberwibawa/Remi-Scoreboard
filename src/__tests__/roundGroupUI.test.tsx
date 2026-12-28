import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { RoundGroupFields } from '../components/RoundGroupFields';
import { RoundGroupHeader } from '../components/RoundGroupHeader';
import {
  locateCurrentGroupLocation,
  suggestGroupLocation,
} from '../location/groupLocation';
import type { RoundGroup, RoundLocation } from '../types';

jest.mock('../location/groupLocation', () => ({
  suggestGroupLocation: jest.fn(),
  locateCurrentGroupLocation: jest.fn(),
}));

jest.mock('../components/RoundTimeField', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { Pressable, Text } = jest.requireActual<typeof import('react-native')>('react-native');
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
          onPress: () => onChange('2026-12-28T12:30:00.000Z'),
        },
        React.createElement(Text, null, value ?? 'Atur waktu'),
      ),
  };
});

jest.mock('@expo/vector-icons', () => ({ MaterialIcons: () => null }));

const mockedSuggest = jest.mocked(suggestGroupLocation);
const mockedLocate = jest.mocked(locateCurrentGroupLocation);

const LOCATION: RoundLocation = {
  label: 'Jl. Mawar',
  latitude: -7.9,
  longitude: 112.6,
};

beforeEach(() => {
  jest.clearAllMocks();
  mockedSuggest.mockResolvedValue(null);
});

describe('RoundGroupHeader', () => {
  it('menampilkan nomor dan metadata babak lalu memanggil onPress', async () => {
    const group: RoundGroup = {
      groupNumber: 2,
      playedAt: new Date(2026, 11, 28, 19, 30).toISOString(),
      location: { label: 'Rumah Andi' },
    };
    const onPress = jest.fn();
    await render(<RoundGroupHeader group={group} onPress={onPress} />);

    expect(screen.getByText('Babak 2')).toBeTruthy();
    expect(screen.getByText('28 Des 2026, 19.30 • Rumah Andi')).toBeTruthy();
    expect(
      screen.getByLabelText(
        'Babak 2. 28 Des 2026, 19.30 • Rumah Andi. Ketuk untuk ubah waktu dan lokasi.',
      ),
    ).toBeTruthy();

    await fireEvent.press(
      screen.getByRole('button', { name: /Babak 2\./ }),
    );
    expect(onPress).toHaveBeenCalledWith(group);
  });
});

describe('RoundGroupFields', () => {
  it('mengubah teks lokasi tanpa koordinat dan mengosongkan lokasi jadi null', async () => {
    const onChange = jest.fn();
    const initial = {
      playedAt: null,
      location: { label: 'Rumah Andi', latitude: -7.9, longitude: 112.6 },
    };
    const result = await render(
      <RoundGroupFields value={initial} onChange={onChange} fallbackLocation={null} />,
    );

    await fireEvent.changeText(screen.getByLabelText('Lokasi babak'), 'Rumah Budi');
    expect(onChange).toHaveBeenLastCalledWith({
      playedAt: null,
      location: { label: 'Rumah Budi' },
    });

    await result.rerender(
      <RoundGroupFields
        value={{ playedAt: null, location: { label: 'Rumah Budi' } }}
        onChange={onChange}
        fallbackLocation={null}
      />,
    );
    await fireEvent.changeText(screen.getByLabelText('Lokasi babak'), '');
    expect(onChange).toHaveBeenLastCalledWith({ playedAt: null, location: null });

    await result.rerender(
      <RoundGroupFields
        value={{ playedAt: null, location: { label: 'Rumah Budi' } }}
        onChange={onChange}
        fallbackLocation={null}
      />,
    );
    await fireEvent.press(screen.getByLabelText('Kosongkan lokasi babak'));
    expect(onChange).toHaveBeenLastCalledWith({ playedAt: null, location: null });
  });

  it('menerapkan saran lokasi otomatis dari fallback', async () => {
    mockedSuggest.mockResolvedValue(LOCATION);
    const onChange = jest.fn();
    await render(
      <RoundGroupFields
        value={{ playedAt: null, location: null }}
        onChange={onChange}
        autoSuggest
        fallbackLocation={null}
      />,
    );

    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith({ playedAt: null, location: LOCATION }),
    );
  });

  it('tidak menimpa lokasi yang diketik pengguna saat saran selesai belakangan', async () => {
    let resolveSuggest!: (value: RoundLocation | null) => void;
    mockedSuggest.mockReturnValue(
      new Promise<RoundLocation | null>((resolve) => {
        resolveSuggest = resolve;
      }),
    );
    const onChange = jest.fn();
    await render(
      <RoundGroupFields
        value={{ playedAt: null, location: null }}
        onChange={onChange}
        autoSuggest
        fallbackLocation={null}
      />,
    );

    await fireEvent.changeText(screen.getByLabelText('Lokasi babak'), 'Rumah Budi');
    expect(onChange).toHaveBeenCalledWith({
      playedAt: null,
      location: { label: 'Rumah Budi' },
    });
    onChange.mockClear();

    await act(async () => {
      resolveSuggest(LOCATION);
    });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('tombol Pakai lokasi saat ini mengisi lokasi dari hasil sukses', async () => {
    mockedLocate.mockResolvedValue({ location: LOCATION });
    const onChange = jest.fn();
    await render(
      <RoundGroupFields
        value={{ playedAt: null, location: null }}
        onChange={onChange}
        fallbackLocation={null}
      />,
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Pakai lokasi saat ini' }));

    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith({ playedAt: null, location: LOCATION }),
    );
  });

  it('menampilkan error tanpa mengubah lokasi saat Pakai lokasi gagal', async () => {
    mockedLocate.mockResolvedValue({ error: 'Izin lokasi diperlukan untuk memakai lokasi saat ini.' });
    const onChange = jest.fn();
    await render(
      <RoundGroupFields
        value={{ playedAt: null, location: { label: 'Rumah Andi' } }}
        onChange={onChange}
        fallbackLocation={null}
      />,
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Pakai lokasi saat ini' }));

    await waitFor(() =>
      expect(screen.getByText('Izin lokasi diperlukan untuk memakai lokasi saat ini.')).toBeTruthy(),
    );
    expect(onChange).not.toHaveBeenCalled();
  });
});
