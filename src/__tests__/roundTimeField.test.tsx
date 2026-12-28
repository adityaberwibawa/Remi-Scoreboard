import { Platform } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { RoundTimeField } from '../components/RoundTimeField';

const { fromDateTimeLocalValue, toDateTimeLocalValue } = jest.requireActual<
  typeof import('../components/RoundTimeField.web')
>('../components/RoundTimeField.web');

const mockFixed = new Date(2026, 11, 28, 19, 30);

jest.mock('@react-native-community/datetimepicker', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { Pressable, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: ({
      mode,
      onChange,
    }: {
      mode?: string;
      onChange?: (event: { type: string }, date: Date) => void;
    }) =>
      React.createElement(
        Pressable,
        {
          accessibilityRole: 'button',
          accessibilityLabel: `picker-${mode}`,
          onPress: () => onChange?.({ type: 'set' }, mockFixed),
        },
        React.createElement(Text, null, mode),
      ),
  };
});

describe('RoundTimeField', () => {
  it('membuka pemilih, memilih tanggal-jam, lalu mengirim ISO', async () => {
    const onChange = jest.fn();
    await render(<RoundTimeField value={null} onChange={onChange} />);

    await fireEvent.press(screen.getByLabelText('Waktu main, belum diatur'));

    if (Platform.OS === 'ios') {
      await fireEvent.press(screen.getByLabelText('picker-datetime'));
      await fireEvent.press(screen.getByRole('button', { name: 'Simpan' }));
    } else {
      await fireEvent.press(screen.getByLabelText('picker-date'));
      await fireEvent.press(screen.getByLabelText('picker-time'));
    }

    expect(onChange).toHaveBeenCalledWith(mockFixed.toISOString());
  });

  it('menampilkan waktu terformat dan label aksesibilitas yang menyebut waktunya', async () => {
    await render(<RoundTimeField value={mockFixed.toISOString()} onChange={() => undefined} />);

    expect(screen.getByText('28 Des 2026, 19.30')).toBeTruthy();
    expect(screen.getByLabelText('Waktu main, 28 Des 2026, 19.30')).toBeTruthy();
  });
});

describe('RoundTimeField.web helpers', () => {
  it('mengonversi ISO ke nilai lokal datetime-local', () => {
    expect(toDateTimeLocalValue(mockFixed.toISOString())).toBe('2026-12-28T19:30');
    expect(toDateTimeLocalValue(null)).toBe('');
    expect(toDateTimeLocalValue('invalid')).toBe('');
  });

  it('mengonversi datetime-local kembali ke ISO dan mengabaikan input kosong', () => {
    expect(fromDateTimeLocalValue('2026-12-28T19:30')).toBe(mockFixed.toISOString());
    expect(fromDateTimeLocalValue('')).toBeNull();
    expect(fromDateTimeLocalValue('bukan tanggal')).toBeNull();
  });
});
