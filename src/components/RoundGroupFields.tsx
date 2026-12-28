import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { locateCurrentGroupLocation, suggestGroupLocation } from '../location/groupLocation';
import { MAX_LOCATION_LABEL_LENGTH, toRoundLocation } from '../roundGroup';
import { Colors, FontFamily, MIN_TOUCH, PressedStyle, Radius } from '../theme';
import type { RoundGroupMetadata, RoundLocation } from '../types';
import { RoundTimeField } from './RoundTimeField';

export interface RoundGroupFieldsProps {
  value: RoundGroupMetadata;
  onChange: (next: RoundGroupMetadata) => void;
  autoSuggest?: boolean;
  fallbackLocation: RoundLocation | null;
}

export function RoundGroupFields({
  value,
  onChange,
  autoSuggest = false,
  fallbackLocation,
}: RoundGroupFieldsProps) {
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const touchedRef = useRef(false);
  const mountedRef = useRef(true);
  const fallbackRef = useRef(fallbackLocation);

  useEffect(() => {
    valueRef.current = value;
    onChangeRef.current = onChange;
  }, [value, onChange]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!autoSuggest) return;
    let cancelled = false;
    void suggestGroupLocation(fallbackRef.current)
      .then((suggested) => {
        if (cancelled || !mountedRef.current || touchedRef.current || !suggested) return;
        const current = valueRef.current;
        if (current.location !== null) return;
        onChangeRef.current({ ...current, location: suggested });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [autoSuggest]);

  const handleTimeChange = (iso: string) => {
    onChange({ ...value, playedAt: iso });
  };

  const handleLocationChange = (text: string) => {
    touchedRef.current = true;
    setLocationError(null);
    onChange({
      ...value,
      location: text.trim().length === 0 ? null : { label: text },
    });
  };

  const handleLocationBlur = () => {
    const normalized = toRoundLocation(value.location);
    if ((normalized?.label ?? '') !== (value.location?.label ?? '')) {
      onChange({ ...value, location: normalized });
    }
  };

  const clearLocation = () => {
    touchedRef.current = true;
    setLocationError(null);
    onChange({ ...value, location: null });
  };

  const locateCurrent = async () => {
    if (locating) return;
    setLocating(true);
    setLocationError(null);
    const result = await locateCurrentGroupLocation();
    if (!mountedRef.current) return;
    setLocating(false);
    if ('error' in result) {
      setLocationError(result.error);
      return;
    }
    touchedRef.current = true;
    onChangeRef.current({ ...valueRef.current, location: result.location });
  };

  return (
    <View style={styles.wrap}>
      <RoundTimeField value={value.playedAt} onChange={handleTimeChange} />
      <View style={styles.locationBlock}>
        <Text style={styles.label}>Lokasi babak</Text>
        <View style={styles.inputWrap}>
          <TextInput
            accessibilityLabel="Lokasi babak"
            placeholder="Contoh: Rumah Andi"
            placeholderTextColor={Colors.muted}
            maxLength={MAX_LOCATION_LABEL_LENGTH}
            value={value.location?.label ?? ''}
            onChangeText={handleLocationChange}
            onBlur={handleLocationBlur}
            style={styles.input}
          />
          {value.location ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Kosongkan lokasi babak"
              onPress={clearLocation}
              style={({ pressed }) => [styles.clearBtn, pressed && PressedStyle]}>
              <MaterialIcons name="close" size={18} color={Colors.muted} />
            </Pressable>
          ) : null}
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Pakai lokasi saat ini"
        accessibilityState={{ disabled: locating, busy: locating }}
        disabled={locating}
        onPress={() => void locateCurrent()}
        style={({ pressed }) => [
          styles.locateBtn,
          pressed && !locating && PressedStyle,
          locating && styles.disabled,
        ]}>
        <MaterialIcons name="my-location" size={18} color={Colors.accent} />
        <Text style={styles.locateText}>
          {locating ? 'Mengambil lokasi…' : 'Pakai lokasi saat ini'}
        </Text>
      </Pressable>
      {locationError ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {locationError}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  locationBlock: { gap: 6 },
  label: { color: Colors.muted, fontFamily: FontFamily.bodyMedium, fontSize: 13 },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: MIN_TOUCH,
    backgroundColor: Colors.raised,
    borderWidth: 1,
    borderColor: Colors.controlBorder,
    borderRadius: Radius.md,
  },
  input: {
    flex: 1,
    minHeight: MIN_TOUCH,
    color: Colors.ink,
    fontFamily: FontFamily.body,
    fontSize: 15,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  clearBtn: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locateBtn: {
    minHeight: MIN_TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.raised,
    borderWidth: 1,
    borderColor: Colors.controlBorder,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
  },
  locateText: { color: Colors.ink, fontFamily: FontFamily.bodyMedium, fontSize: 14 },
  disabled: { opacity: 0.6 },
  error: { color: Colors.danger, fontFamily: FontFamily.bodyMedium, fontSize: 13 },
});
