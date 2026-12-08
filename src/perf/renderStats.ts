import { useEffect } from 'react';
import type { RenderCountEntry } from './types';

/**
 * Registry hitungan render berbasis commit React.
 * Dipakai untuk membandingkan komponen mana yang paling sering render
 * sebelum dan sesudah optimasi.
 */
const counts = new Map<string, number>();

export function recordRender(name: string): void {
  counts.set(name, (counts.get(name) ?? 0) + 1);
}

export function resetRenderCounts(): void {
  counts.clear();
}

export function snapshotRenderCounts(limit = 24): RenderCountEntry[] {
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, limit);
}

/** Mencatat satu commit render untuk komponen pemanggil. */
export function useRenderCount(name: string): void {
  useEffect(() => {
    recordRender(name);
  });
}
