import React from 'react';
import { Colors, FontFamily, MIN_TOUCH, Radius } from '../theme';

export interface RoundTimeFieldProps {
  value: string | null;
  onChange: (iso: string) => void;
  disabled?: boolean;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function toDateTimeLocalValue(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return '';
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

export function fromDateTimeLocalValue(text: string): string | null {
  if (!text) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(text);
  if (!match) return null;
  const date = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
  );
  if (!Number.isFinite(date.getTime())) return null;
  return date.toISOString();
}

export function RoundTimeField({ value, onChange, disabled }: RoundTimeFieldProps) {
  return React.createElement('input', {
    type: 'datetime-local',
    value: toDateTimeLocalValue(value),
    'aria-label': 'Waktu main',
    disabled,
    style: {
      width: '100%',
      minHeight: MIN_TOUCH,
      backgroundColor: Colors.raised,
      borderColor: Colors.controlBorder,
      borderWidth: 1,
      borderRadius: Radius.md,
      color: Colors.ink,
      fontFamily: FontFamily.body,
      fontSize: 15,
      paddingLeft: 12,
      paddingRight: 12,
      colorScheme: 'dark',
      opacity: disabled ? 0.6 : 1,
      boxSizing: 'border-box',
    },
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      const iso = fromDateTimeLocalValue(event.target.value);
      if (iso) onChange(iso);
    },
  });
}
