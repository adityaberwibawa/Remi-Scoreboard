/**
 * Bukti regresi optimasi rendering ScoreModal.
 *
 * Sebelum optimasi, setiap ketikan pada satu stepper skor me-render ulang
 * seluruh baris pemain. Setelah `ScoreRow` di-memo, hanya baris yang berubah
 * yang boleh render ulang.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ScoreModal } from '../components/ScoreModal';
import type { Player } from '../types';

const mockStepperRenders: Record<string, number> = {};

jest.mock('@expo/vector-icons', () => ({ MaterialIcons: () => null }));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('../components/NumberStepper', () => {
  const { TextInput } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    NumberStepper: ({
      label,
      value,
      onChange,
    }: {
      label: string;
      value: string;
      onChange: (value: string) => void;
    }) => {
      mockStepperRenders[label] = (mockStepperRenders[label] ?? 0) + 1;
      return (
        <TextInput
          accessibilityLabel={`Skor ${label}`}
          value={value}
          onChangeText={onChange}
        />
      );
    },
  };
});

function makePlayer(id: string, name: string): Player {
  return {
    id,
    name,
    avatar: { type: 'initials', colorStyle: 'emerald' },
    suit: '♠',
    gamesPlayed: 0,
    wins: 0,
    isDealer: false,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('ScoreModal', () => {
  it('hanya me-render ulang baris pemain yang nilainya berubah', async () => {
    const players = [
      { player: makePlayer('a', 'Ani'), total: 10, initial: 1 },
      { player: makePlayer('b', 'Budi'), total: 20, initial: 2 },
      { player: makePlayer('c', 'Citra'), total: 30, initial: 3 },
    ];

    await render(
      <ScoreModal
        title="Input Skor Ronde 1"
        subtitle="Ronde 1"
        players={players}
        saveLabel="Simpan"
        onSave={() => undefined}
        onClose={() => undefined}
      />,
    );

    const before = { ...mockStepperRenders };

    fireEvent.changeText(screen.getByLabelText('Skor Ani'), '5');

    await waitFor(() => {
      expect(screen.getByLabelText('Skor Ani').props.value).toBe('5');
    });

    // Baris yang diketik memang render ulang...
    expect(mockStepperRenders.Ani).toBeGreaterThan(before.Ani);
    // ...tetapi baris lain tidak ikut render ulang berkat React.memo.
    expect(mockStepperRenders.Budi).toBe(before.Budi);
    expect(mockStepperRenders.Citra).toBe(before.Citra);
  });
});
