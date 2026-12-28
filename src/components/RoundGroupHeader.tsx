import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { formatGroupMeta } from '../roundGroup';
import { Colors, FontFamily, MIN_TOUCH, PressedStyle } from '../theme';
import type { RoundGroup } from '../types';

export interface RoundGroupHeaderProps {
  group: RoundGroup;
  onPress: (group: RoundGroup) => void;
}

export function RoundGroupHeader({ group, onPress }: RoundGroupHeaderProps) {
  const meta = formatGroupMeta(group);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Babak ${group.groupNumber}. ${meta}. Ketuk untuk ubah waktu dan lokasi.`}
      onPress={() => onPress(group)}
      style={({ pressed }) => [styles.header, pressed && PressedStyle]}>
      <View style={styles.texts}>
        <Text style={styles.title}>Babak {group.groupNumber}</Text>
        <Text style={styles.meta} numberOfLines={1}>
          {meta}
        </Text>
      </View>
      <MaterialIcons name="edit" size={18} color={Colors.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    width: '100%',
    minHeight: MIN_TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.raised,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  texts: { flex: 1 },
  title: { color: Colors.ink, fontFamily: FontFamily.bodySemi, fontSize: 14 },
  meta: { color: Colors.muted, fontFamily: FontFamily.body, fontSize: 12, marginTop: 2 },
});
