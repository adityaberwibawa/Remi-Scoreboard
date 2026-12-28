import { memo, useCallback, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, FontFamily, MIN_TOUCH, PressedStyle, Radius } from '../theme';
import { formatGroupMeta } from '../roundGroup';
import type {
  Player,
  RoundGroup,
  RoundGroupInput,
  RoundGroupMetadata,
  RoundLocation,
} from '../types';
import { AppButton } from './AppButton';
import { NumberStepper } from './NumberStepper';
import { PlayerAvatar } from './PlayerAvatar';
import { RoundGroupFields } from './RoundGroupFields';

export interface ScoreModalPlayer {
  player: Player;
  total: number;
  initial: number;
}

interface Props {
  title: string;
  subtitle: string;
  players: ScoreModalPlayer[];
  saveLabel: string;
  onSave: (scores: Record<string, number>, newGroup?: RoundGroupInput) => void;
  onClose: () => void;
  /** Spinner pada tombol simpan; mencegah tekan ganda. */
  saving?: boolean;
  nextGroupNumber?: number;
  activeGroup?: RoundGroup | null;
  previousLocation?: RoundLocation | null;
}

interface ScoreRowProps {
  player: Player;
  total: number;
  value: string;
  onChangeValue: (playerId: string, value: string) => void;
}

/** Satu baris pemain di-memo: mengetik di stepper tidak me-render ulang baris lain. */
const ScoreRow = memo(function ScoreRow({
  player,
  total,
  value,
  onChangeValue,
}: ScoreRowProps) {
  const handleChange = useCallback(
    (v: string) => onChangeValue(player.id, v),
    [onChangeValue, player.id],
  );
  return (
    <View style={styles.row}>
      <View style={styles.identity}>
        <PlayerAvatar name={player.name} avatar={player.avatar} size={40} />
        <View style={styles.nameWrap}>
          <Text style={styles.name} numberOfLines={1}>
            {player.name}
          </Text>
          <Text style={styles.total}>Total: {total} pts</Text>
        </View>
      </View>
      <View style={styles.stepper}>
        <NumberStepper
          label={player.name}
          value={value}
          onChange={handleChange}
          hint="boleh negatif untuk pentung"
        />
      </View>
    </View>
  );
});

/**
 * Modal input skor: satu stepper per pemain. Nilai awal = skor tersimpan.
 * Komponen di-mount hanya saat dibuka agar nilai awal selalu sesuai ronde.
 */
export function ScoreModal({
  title,
  subtitle,
  players,
  saveLabel,
  onSave,
  onClose,
  saving,
  nextGroupNumber,
  activeGroup,
  previousLocation,
}: Props) {
  const insets = useSafeAreaInsets();
  const [values, setValues] = useState<Record<string, string>>(() => {
    const seed: Record<string, string> = {};
    for (const p of players) seed[p.player.id] = String(p.initial);
    return seed;
  });
  const [error, setError] = useState<string | null>(null);
  const [startingNewGroup, setStartingNewGroup] = useState(false);
  const [draft, setDraft] = useState<RoundGroupMetadata>(() => ({
    playedAt: new Date().toISOString(),
    location: null,
  }));
  const [groupBlockKey, setGroupBlockKey] = useState(0);

  const hasGroupControls = nextGroupNumber !== undefined;
  const showGroupBlock = hasGroupControls && (activeGroup == null || startingNewGroup);

  const startNewGroup = () => {
    setDraft({ playedAt: new Date().toISOString(), location: null });
    setGroupBlockKey((key) => key + 1);
    setStartingNewGroup(true);
  };

  const cancelNewGroup = () => {
    setStartingNewGroup(false);
    setDraft({ playedAt: new Date().toISOString(), location: null });
    setGroupBlockKey((key) => key + 1);
  };

  const setValue = useCallback((playerId: string, value: string) => {
    setValues((prev) => ({ ...prev, [playerId]: value }));
    setError(null);
  }, []);

  const parsed = useMemo(() => {
    const out: Record<string, number> = {};
    for (const p of players) {
      const raw = (values[p.player.id] ?? '').trim().replace(',', '.');
      const num = Number(raw);
      if (raw === '' || !Number.isFinite(num)) return null;
      out[p.player.id] = Math.trunc(num);
    }
    return out;
  }, [values, players]);

  return (
    <Modal
      visible
      transparent
      animationType="slide"
      onRequestClose={onClose}
      accessibilityViewIsModal>
      <View style={styles.overlay}>
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
          <View style={styles.header}>
            <View style={styles.headerIcon}>
              <MaterialIcons name="edit-note" size={22} color={Colors.accent} />
            </View>
            <View style={styles.headerText}>
              <Text accessibilityRole="header" style={styles.title}>
                {title}
              </Text>
              <Text style={styles.subtitle}>{subtitle}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Tutup input skor"
              onPress={onClose}
              style={({ pressed }) => [styles.close, pressed && PressedStyle]}>
              <MaterialIcons name="close" size={20} color={Colors.muted} />
            </Pressable>
          </View>
          <ScrollView
            style={styles.list}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled">
            {hasGroupControls && activeGroup && !startingNewGroup ? (
              <View style={styles.groupSummary}>
                <View style={styles.groupSummaryText}>
                  <Text style={styles.groupSummaryTitle}>Babak {activeGroup.groupNumber}</Text>
                  <Text style={styles.groupSummaryMeta}>{formatGroupMeta(activeGroup)}</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Mulai babak baru"
                  onPress={startNewGroup}
                  style={({ pressed }) => [styles.newGroupBtn, pressed && PressedStyle]}>
                  <MaterialIcons name="add" size={18} color={Colors.accent} />
                  <Text style={styles.newGroupBtnText}>Mulai babak baru</Text>
                </Pressable>
              </View>
            ) : null}
            {showGroupBlock ? (
              <View style={styles.groupBlock}>
                <Text accessibilityRole="header" style={styles.groupBlockTitle}>
                  Babak {nextGroupNumber}
                </Text>
                <RoundGroupFields
                  key={groupBlockKey}
                  value={draft}
                  onChange={setDraft}
                  autoSuggest
                  fallbackLocation={activeGroup ? activeGroup.location : previousLocation ?? null}
                />
                {activeGroup != null ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Batalkan babak baru"
                    onPress={cancelNewGroup}
                    style={({ pressed }) => [styles.cancelGroupBtn, pressed && PressedStyle]}>
                    <Text style={styles.cancelGroupText}>Batalkan babak baru</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            {players.map(({ player, total }) => (
              <ScoreRow
                key={player.id}
                player={player}
                total={total}
                value={values[player.id] ?? ''}
                onChangeValue={setValue}
              />
            ))}
          </ScrollView>
          {error ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          ) : null}
          <View style={styles.footer}>
            <View style={styles.footerBtn}>
              <AppButton label="Batal" variant="ghost" onPress={onClose} />
            </View>
            <View style={[styles.footerBtn, styles.footerMain]}>
              <AppButton
                label={saveLabel}
                loading={saving}
                loadingLabel="Menyimpan…"
                disabled={saving}
                onPress={() => {
                  if (!parsed) {
                    setError('Semua skor harus berupa angka. Tulis 0 bila tanpa skor.');
                    return;
                  }
                  if (showGroupBlock) {
                    onSave(parsed, {
                      playedAt: draft.playedAt ?? new Date().toISOString(),
                      location: draft.location,
                    });
                  } else {
                    onSave(parsed);
                  }
                }}
              />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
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
    paddingTop: 12,
    paddingHorizontal: 16,
    maxHeight: '92%',
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 12 },
  headerIcon: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    borderRadius: Radius.md,
    backgroundColor: Colors.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { flex: 1 },
  title: { color: Colors.ink, fontFamily: FontFamily.display, fontSize: 18 },
  subtitle: { color: Colors.muted, fontFamily: FontFamily.body, fontSize: 13, marginTop: 2 },
  close: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: { flexGrow: 0 },
  listContent: { gap: 12, paddingBottom: 4 },
  groupSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.base,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: 12,
  },
  groupSummaryText: { flex: 1 },
  groupSummaryTitle: { color: Colors.ink, fontFamily: FontFamily.bodySemi, fontSize: 14 },
  groupSummaryMeta: {
    color: Colors.muted,
    fontFamily: FontFamily.body,
    fontSize: 12,
    marginTop: 2,
  },
  newGroupBtn: {
    minHeight: MIN_TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    backgroundColor: Colors.raised,
    borderWidth: 1,
    borderColor: Colors.controlBorder,
    borderRadius: Radius.md,
  },
  newGroupBtnText: { color: Colors.accent, fontFamily: FontFamily.bodySemi, fontSize: 13 },
  groupBlock: {
    gap: 10,
    backgroundColor: Colors.base,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: 12,
  },
  groupBlockTitle: { color: Colors.ink, fontFamily: FontFamily.display, fontSize: 16 },
  cancelGroupBtn: {
    minHeight: MIN_TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelGroupText: { color: Colors.muted, fontFamily: FontFamily.bodyMedium, fontSize: 14 },
  row: {
    backgroundColor: Colors.base,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: 12,
    gap: 10,
  },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  nameWrap: { flex: 1 },
  name: { color: Colors.ink, fontFamily: FontFamily.bodySemi, fontSize: 15 },
  total: { color: Colors.muted, fontFamily: FontFamily.body, fontSize: 12, marginTop: 2 },
  stepper: {},
  error: { color: Colors.danger, fontFamily: FontFamily.bodyMedium, fontSize: 13, marginTop: 8 },
  footer: { flexDirection: 'row', gap: 12, marginTop: 12 },
  footerBtn: { flex: 1 },
  footerMain: { flex: 2 },
});
