import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, FontFamily, MIN_TOUCH, PressedStyle, Radius } from '../theme';
import type { RoundGroup, RoundGroupMetadata } from '../types';
import { AppButton } from './AppButton';
import { RoundGroupFields } from './RoundGroupFields';

export interface EditRoundGroupModalProps {
  group: RoundGroup;
  saving?: boolean;
  deleting?: boolean;
  onSave: (metadata: RoundGroupMetadata) => void;
  onClose: () => void;
  onDelete?: () => void;
}

export function EditRoundGroupModal({
  group,
  saving,
  deleting,
  onSave,
  onClose,
  onDelete,
}: EditRoundGroupModalProps) {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<RoundGroupMetadata>(() => ({
    playedAt: group.playedAt,
    location: group.location,
  }));
  const busy = !!saving || !!deleting;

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
              <MaterialIcons name="edit" size={22} color={Colors.accent} />
            </View>
            <Text accessibilityRole="header" style={styles.title}>
              Ubah Babak {group.groupNumber}
            </Text>
            {onDelete ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Hapus Babak ${group.groupNumber}`}
                accessibilityHint="Babak beserta semua rondenya akan dihapus"
                accessibilityState={{ disabled: busy, busy: !!deleting }}
                disabled={busy}
                onPress={onDelete}
                style={({ pressed }) => [
                  styles.deleteBtn,
                  pressed && !busy && PressedStyle,
                  busy && styles.disabled,
                ]}>
                {deleting ? (
                  <ActivityIndicator size="small" color={Colors.danger} />
                ) : (
                  <MaterialIcons name="delete-outline" size={22} color={Colors.danger} />
                )}
              </Pressable>
            ) : null}
          </View>
          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled">
            <RoundGroupFields
              value={draft}
              onChange={setDraft}
              autoSuggest={false}
              fallbackLocation={null}
            />
          </ScrollView>
          <View style={styles.footer}>
            <View style={styles.footerBtn}>
              <AppButton label="Batal" variant="ghost" disabled={busy} onPress={onClose} />
            </View>
            <View style={[styles.footerBtn, styles.footerMain]}>
              <AppButton
                label="Simpan Info"
                loading={saving}
                loadingLabel="Menyimpan…"
                disabled={busy}
                onPress={() => onSave(draft)}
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
  title: { flex: 1, color: Colors.ink, fontFamily: FontFamily.display, fontSize: 18 },
  deleteBtn: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.6 },
  body: { flexGrow: 0 },
  bodyContent: { paddingBottom: 4 },
  footer: { flexDirection: 'row', gap: 12, marginTop: 12 },
  footerBtn: { flex: 1 },
  footerMain: { flex: 2 },
});
