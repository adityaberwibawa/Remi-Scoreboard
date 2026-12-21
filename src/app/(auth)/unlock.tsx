import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppButton } from '../../components/AppButton';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { Colors, Common, FontFamily, PressedStyle, Radius } from '../../theme';
import { MAX_ATTEMPTS, PIN_LENGTH } from '../../auth/pin';
import { useAuth } from '../../auth/useAuth';
import { useLockoutCountdown } from '../../hooks/useLockoutCountdown';

/** Waktu boot modul: dipakai sebagai nilai awal timer tanpa memanggil Date.now saat render. */
const BOOT_NOW = Date.now();

const KEY_ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
] as const;

interface KeyProps {
  accessibilityLabel: string;
  onPress: () => void;
  disabled: boolean;
  children: (pressed: boolean) => React.ReactNode;
}

function Key({ accessibilityLabel, onPress, disabled, children }: KeyProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.key,
        pressed && !disabled && styles.keyPressed,
        disabled && styles.keyDisabled,
      ]}>
      {({ pressed }) => children(pressed && !disabled)}
    </Pressable>
  );
}

export default function UnlockScreen() {
  const insets = useSafeAreaInsets();
  const unlock = useAuth((s) => s.unlock);
  const unlockWithBiometric = useAuth((s) => s.unlockWithBiometric);
  const resetAppAuth = useAuth((s) => s.resetAppAuth);
  const biometricEnabled = useAuth((s) => s.biometricEnabled);
  const failedAttempts = useAuth((s) => s.failedAttempts);
  const lockUntil = useAuth((s) => s.lockUntil);
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const remaining = useLockoutCountdown(lockUntil, BOOT_NOW);
  const locked = remaining > 0;
  const disabled = busy || locked;
  const left = Math.max(0, MAX_ATTEMPTS - failedAttempts);

  const submit = async (value: string) => {
    if (busy || locked) return;
    setBusy(true);
    setError(null);
    const err = await unlock(value);
    setBusy(false);
    if (err) {
      setError(err);
      setPin('');
    }
  };

  const handleDigit = (digit: string) => {
    if (disabled) return;
    const next = (pin + digit).slice(0, PIN_LENGTH);
    setPin(next);
    setError(null);
    if (next.length === PIN_LENGTH) void submit(next);
  };

  const handleBackspace = () => {
    if (disabled) return;
    setPin((p) => p.slice(0, -1));
    setError(null);
  };

  const submitBio = async () => {
    if (disabled) return;
    setBusy(true);
    setError(null);
    const err = await unlockWithBiometric();
    setBusy(false);
    if (err) {
      setError(err);
    }
  };

  const askReset = () => setConfirmReset(true);

  const status = locked
    ? { text: `Terkunci. Coba lagi dalam ${Math.ceil(remaining / 1000)} detik.`, error: true }
    : error
      ? { text: error, error: true }
      : { text: `Sisa ${left} percobaan sebelum dikunci sementara.`, error: false };

  return (
    <View style={Common.screen}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 },
        ]}
        bounces={false}>
        <View style={styles.panel}>
          <Text accessibilityRole="header" style={styles.title}>
            Masukkan PIN
          </Text>
          <View
            accessible
            accessibilityLabel={`PIN ${pin.length} dari ${PIN_LENGTH} digit terisi`}
            style={styles.dots}>
            {Array.from({ length: PIN_LENGTH }, (_, i) => (
              <View key={i} style={[styles.dot, i < pin.length && styles.dotFilled]} />
            ))}
          </View>
          <View style={styles.statusSlot}>
            <Text
              accessibilityRole={status.error ? 'alert' : undefined}
              style={[styles.status, status.error && styles.statusError]}>
              {status.text}
            </Text>
          </View>

          <View style={styles.keypad}>
            {KEY_ROWS.map((row, rowIndex) => (
              <View key={rowIndex} style={styles.keyRow}>
                {row.map((digit) => (
                  <Key
                    key={digit}
                    accessibilityLabel={`Angka ${digit}`}
                    onPress={() => handleDigit(digit)}
                    disabled={disabled}>
                    {(pressed) => (
                      <Text style={[styles.keyText, pressed && styles.keyTextPressed]}>{digit}</Text>
                    )}
                  </Key>
                ))}
              </View>
            ))}
            <View style={styles.keyRow}>
              <View style={styles.key} />
              <Key
                accessibilityLabel="Angka 0"
                onPress={() => handleDigit('0')}
                disabled={disabled}>
                {(pressed) => (
                  <Text style={[styles.keyText, pressed && styles.keyTextPressed]}>0</Text>
                )}
              </Key>
              <Key
                accessibilityLabel="Hapus digit terakhir"
                onPress={handleBackspace}
                disabled={disabled || pin.length === 0}>
                {(pressed) => (
                  <MaterialIcons
                    name="backspace"
                    size={24}
                    color={pressed ? Colors.onAccent : Colors.muted}
                  />
                )}
              </Key>
            </View>
          </View>

          <View style={styles.footer}>
            {biometricEnabled ? (
              <AppButton
                label="Gunakan Biometrik"
                variant="ghost"
                icon={<MaterialIcons name="fingerprint" size={20} color={Colors.accent} />}
                disabled={disabled}
                disabledReason="Tunggu proses selesai atau timer kunci habis."
                onPress={submitBio}
              />
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Lupa PIN? Reset kunci"
              onPress={askReset}
              style={({ pressed }) => [styles.reset, pressed && PressedStyle]}>
              <Text style={styles.resetText}>Lupa PIN? Reset kunci</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
      <ConfirmSheet
        visible={confirmReset}
        title="Reset kunci?"
        message="PIN dan biometrik akan dihapus dari perangkat ini. Aplikasi bisa dipakai tanpa PIN dan PIN bisa diatur lagi di Pengaturan. Data permainan tetap ada."
        confirmLabel="Reset"
        destructive
        onCancel={() => setConfirmReset(false)}
        onConfirm={async () => {
          setConfirmReset(false);
          await resetAppAuth();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  panel: { width: '100%', maxWidth: 320 },
  title: {
    color: Colors.ink,
    fontFamily: FontFamily.display,
    fontSize: 20,
    textAlign: 'center',
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 20,
    marginTop: 24,
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: Radius.full,
    backgroundColor: Colors.controlBorder,
  },
  dotFilled: { backgroundColor: Colors.accent },
  statusSlot: {
    minHeight: 40,
    justifyContent: 'center',
    marginTop: 12,
  },
  status: {
    color: Colors.muted,
    fontFamily: FontFamily.body,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  statusError: { color: Colors.danger, fontFamily: FontFamily.bodyMedium },
  keypad: {
    alignSelf: 'center',
    gap: 12,
    marginTop: 8,
  },
  keyRow: {
    flexDirection: 'row',
    gap: 24,
  },
  key: {
    width: 64,
    height: 64,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyPressed: { backgroundColor: Colors.accent },
  keyDisabled: { opacity: 0.4 },
  keyText: {
    color: Colors.ink,
    fontFamily: FontFamily.display,
    fontSize: 26,
  },
  keyTextPressed: { color: Colors.onAccent },
  footer: {
    marginTop: 24,
    gap: 8,
  },
  reset: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetText: {
    color: Colors.accent,
    fontFamily: FontFamily.bodySemi,
    fontSize: 14,
  },
});
