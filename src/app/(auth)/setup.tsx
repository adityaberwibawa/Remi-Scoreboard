import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { AppButton } from '../../components/AppButton';
import { AppHeader } from '../../components/AppHeader';
import { Colors, Common, FontFamily, MIN_TOUCH, Radius } from '../../theme';
import { PIN_LENGTH } from '../../auth/pin';
import { useAuth } from '../../auth/useAuth';

function sanitizePin(value: string): string {
  return value.replace(/\D/g, '').slice(0, PIN_LENGTH);
}

export default function SetupScreen() {
  const hasPin = useAuth((s) => s.hasPin);
  const setupPin = useAuth((s) => s.setupPin);
  const changePin = useAuth((s) => s.changePin);
  const [current, setCurrent] = useState('');
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy) return;
    if (pin !== confirm) {
      setError('Konfirmasi PIN tidak sama.');
      return;
    }
    setBusy(true);
    setError(null);
    const err = hasPin ? await changePin(current, pin) : await setupPin(pin);
    if (err) {
      setError(err);
      setBusy(false);
      return;
    }
    setBusy(false);
    router.dismissTo('/settings');
  };

  return (
    <View style={Common.screen}>
      <AppHeader
        title={hasPin ? 'Ubah PIN' : 'Atur PIN'}
        subtitle={
          hasPin
            ? 'Masukkan PIN saat ini lalu buat PIN baru'
            : 'Buat PIN 6 digit agar data meja tetap privat'
        }
        showBack
      />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            {hasPin ? (
              <>
                <Text style={styles.label}>PIN saat ini</Text>
                <TextInput
                  accessibilityLabel="PIN saat ini"
                  value={current}
                  onChangeText={(v) => {
                    setCurrent(sanitizePin(v));
                    setError(null);
                  }}
                  keyboardType="number-pad"
                  secureTextEntry
                  maxLength={PIN_LENGTH}
                  returnKeyType="next"
                  style={styles.input}
                />
              </>
            ) : null}
            <Text style={styles.label}>PIN baru ({PIN_LENGTH} digit)</Text>
            <TextInput
              accessibilityLabel="PIN baru"
              value={pin}
              onChangeText={(v) => {
                setPin(sanitizePin(v));
                setError(null);
              }}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={PIN_LENGTH}
              returnKeyType="next"
              style={styles.input}
            />
            <Text style={styles.label}>Konfirmasi PIN</Text>
            <TextInput
              accessibilityLabel="Konfirmasi PIN"
              value={confirm}
              onChangeText={(v) => {
                setConfirm(sanitizePin(v));
                setError(null);
              }}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={PIN_LENGTH}
              returnKeyType="done"
              onSubmitEditing={submit}
              style={styles.input}
            />
            {error ? (
              <Text accessibilityRole="alert" style={styles.error}>
                {error}
              </Text>
            ) : null}
            <AppButton
              label={hasPin ? 'Simpan PIN Baru' : 'Simpan PIN'}
              onPress={submit}
              loading={busy}
              loadingLabel="Menyimpan…"
              disabled={
                busy ||
                pin.length !== PIN_LENGTH ||
                confirm.length !== PIN_LENGTH ||
                (hasPin && current.length !== PIN_LENGTH)
              }
              disabledReason={
                hasPin
                  ? 'Isi PIN saat ini, PIN baru 6 digit, dan konfirmasinya.'
                  : 'Isi PIN 6 digit dan konfirmasinya dulu.'
              }
            />
            <Text style={styles.hint}>
              PIN hanya tersimpan sebagai hash di Keychain/Keystore perangkat, tidak pernah
              plaintext.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: 16 },
  card: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    padding: 16,
    gap: 10,
  },
  label: { color: Colors.muted, fontFamily: FontFamily.bodyMedium, fontSize: 13 },
  input: {
    minHeight: MIN_TOUCH,
    backgroundColor: Colors.raised,
    borderWidth: 1,
    borderColor: Colors.controlBorder,
    borderRadius: Radius.md,
    color: Colors.ink,
    fontFamily: FontFamily.display,
    fontSize: 22,
    textAlign: 'center',
    letterSpacing: 8,
    paddingHorizontal: 12,
  },
  error: { color: Colors.danger, fontFamily: FontFamily.bodyMedium, fontSize: 13 },
  hint: { color: Colors.muted, fontFamily: FontFamily.body, fontSize: 12 },
});
