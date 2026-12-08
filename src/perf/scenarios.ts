import type { PerfScenarioId } from './types';

export interface PerfScenario {
  id: PerfScenarioId;
  label: string;
  description: string;
  steps: string[];
}

/** Skenario baku agar baseline dan pengukuran sesudah memakai beban kerja yang sama. */
export const PERF_SCENARIOS: PerfScenario[] = [
  {
    id: 'full-tour',
    label: 'Tur lengkap',
    description: 'Disarankan — mencakup dashboard, tabel skor, modal, dan ranking.',
    steps: [
      'Mulai rekam, lalu kembali ke Home.',
      'Scroll daftar sesi/template selama ±5 detik.',
      'Buka sesi yang sedang berjalan.',
      'Buka modal skor satu pemain dan ketik 5 nilai.',
      'Buka modal ranking, lalu tutup.',
      'Tunggu rekaman berhenti otomatis.',
    ],
  },
  {
    id: 'dashboard',
    label: 'Dashboard',
    description: 'Scroll Home, buka-tutup Pengaturan, lalu kembali.',
    steps: [
      'Mulai rekam, lalu kembali ke Home.',
      'Scroll daftar sesi dan template selama ±8 detik.',
      'Buka Pengaturan, lalu kembali.',
      'Tunggu rekaman berhenti otomatis.',
    ],
  },
  {
    id: 'scoring',
    label: 'Input skor',
    description: 'Buka sesi berjalan dan ketik beberapa nilai.',
    steps: [
      'Mulai rekam, lalu buka sesi yang sedang berjalan.',
      'Buka modal skor satu pemain.',
      'Ketik 5 nilai berbeda, lalu simpan.',
      'Ulangi sekali lagi, lalu tutup modal.',
      'Tunggu rekaman berhenti otomatis.',
    ],
  },
  {
    id: 'players',
    label: 'Kelola pemain',
    description: 'Ketik nama baru dan scroll daftar pemain.',
    steps: [
      'Mulai rekam, lalu buka tab Pemain.',
      'Ketik nama pada kolom tambah pemain (tanpa menyimpan).',
      'Hapus ketikan, lalu scroll daftar pemain.',
      'Tunggu rekaman berhenti otomatis.',
    ],
  },
  {
    id: 'location',
    label: 'Peta & lokasi',
    description: 'Buka tab Lokasi, geser peta, dan ketik nama area.',
    steps: [
      'Mulai rekam, lalu buka tab Lokasi.',
      'Geser peta dan tunggu lokasi diperbarui.',
      'Ketik nama area pada kolom pencarian.',
      'Tunggu rekaman berhenti otomatis.',
    ],
  },
];

export const PERF_DURATIONS = [
  { ms: 10_000, label: '10 detik' },
  { ms: 20_000, label: '20 detik' },
  { ms: 30_000, label: '30 detik' },
] as const;

export function scenarioById(id: PerfScenarioId): PerfScenario {
  return PERF_SCENARIOS.find((scenario) => scenario.id === id) ?? PERF_SCENARIOS[0];
}

export function scenarioLabel(id: PerfScenarioId): string {
  return scenarioById(id).label;
}

export function durationLabel(ms: number): string {
  return `${Math.round(ms / 1000)} detik`;
}
