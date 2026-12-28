import { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { MaterialIcons } from '@expo/vector-icons';
import { formatPlayedAtId } from '../roundGroup';
import { Colors, FontFamily, MIN_TOUCH, PressedStyle, Radius } from '../theme';
import { AppButton } from './AppButton';

export interface RoundTimeFieldProps {
  value: string | null;
  onChange: (iso: string) => void;
  disabled?: boolean;
}

function parseValue(value: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

export function RoundTimeField({ value, onChange, disabled }: RoundTimeFieldProps) {
  const [show, setShow] = useState(false);
  const [draft, setDraft] = useState(() => parseValue(value) ?? new Date());
  const [androidMode, setAndroidMode] = useState<'date' | 'time' | null>(null);
  const [androidDraft, setAndroidDraft] = useState<Date | null>(null);

  const formatted = formatPlayedAtId(value);
  const display = formatted || 'Atur waktu';

  const open = () => {
    if (disabled) return;
    const initial = parseValue(value) ?? new Date();
    if (Platform.OS === 'ios') {
      setDraft(initial);
      setShow(true);
    } else if (Platform.OS === 'android') {
      setAndroidDraft(initial);
      setAndroidMode('date');
    }
  };

  const handleIosChange = (event: DateTimePickerEvent, date?: Date) => {
    if (event.type === 'dismissed') {
      setShow(false);
      return;
    }
    if (date) setDraft(date);
  };

  const confirmIos = () => {
    setShow(false);
    onChange(draft.toISOString());
  };

  const handleAndroidChange = (event: DateTimePickerEvent, date?: Date) => {
    if (event.type !== 'set' || !date || !androidMode) {
      setAndroidMode(null);
      setAndroidDraft(null);
      return;
    }
    const base = androidDraft ?? parseValue(value) ?? new Date();
    if (androidMode === 'date') {
      setAndroidDraft(
        new Date(date.getFullYear(), date.getMonth(), date.getDate(), base.getHours(), base.getMinutes()),
      );
      setAndroidMode('time');
      return;
    }
    const combined = new Date(
      base.getFullYear(),
      base.getMonth(),
      base.getDate(),
      date.getHours(),
      date.getMinutes(),
    );
    setAndroidMode(null);
    setAndroidDraft(null);
    onChange(combined.toISOString());
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Waktu main, ${formatted || 'belum diatur'}`}
        accessibilityHint="Ketuk untuk mengubah waktu"
        accessibilityState={{ disabled: !!disabled }}
        disabled={disabled}
        onPress={open}
        style={({ pressed }) => [
          styles.field,
          pressed && !disabled && PressedStyle,
          disabled && styles.disabled,
        ]}>
        <View style={styles.iconWrap}>
          <MaterialIcons name="schedule" size={18} color={Colors.muted} />
        </View>
        <View style={styles.textWrap}>
          <Text style={styles.label}>Waktu main</Text>
          <Text style={[styles.value, !formatted && styles.placeholder]}>{display}</Text>
        </View>
        <MaterialIcons name="chevron-right" size={20} color={Colors.muted} />
      </Pressable>
      {Platform.OS === 'android' && androidMode ? (
        <DateTimePicker
          value={androidDraft ?? new Date()}
          mode={androidMode}
          display="default"
          is24Hour
          onChange={handleAndroidChange}
        />
      ) : null}
      {Platform.OS === 'ios' && show ? (
        <Modal
          visible
          transparent
          animationType="slide"
          onRequestClose={() => setShow(false)}
          accessibilityViewIsModal>
          <View style={styles.overlay}>
            <View style={styles.sheet}>
              <Text accessibilityRole="header" style={styles.sheetTitle}>
                Waktu main
              </Text>
              <DateTimePicker
                value={draft}
                mode="datetime"
                display="spinner"
                locale="id-ID"
                themeVariant="dark"
                textColor={Colors.ink}
                onChange={handleIosChange}
              />
              <View style={styles.actions}>
                <View style={styles.action}>
                  <AppButton label="Batal" variant="ghost" onPress={() => setShow(false)} />
                </View>
                <View style={styles.action}>
                  <AppButton label="Simpan" onPress={confirmIos} />
                </View>
              </View>
            </View>
          </View>
        </Modal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: MIN_TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: Colors.raised,
    borderWidth: 1,
    borderColor: Colors.controlBorder,
    borderRadius: Radius.md,
  },
  disabled: { opacity: 0.6 },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: Radius.sm,
    backgroundColor: Colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: { flex: 1 },
  label: { color: Colors.muted, fontFamily: FontFamily.bodyMedium, fontSize: 12 },
  value: { color: Colors.ink, fontFamily: FontFamily.bodySemi, fontSize: 15, marginTop: 2 },
  placeholder: { color: Colors.muted },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.card,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    borderTopWidth: 1,
    borderColor: Colors.border,
    paddingTop: 16,
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 12,
  },
  sheetTitle: { color: Colors.ink, fontFamily: FontFamily.display, fontSize: 18 },
  actions: { flexDirection: 'row', gap: 12 },
  action: { flex: 1 },
});
