# Implementasi Sprint 11 — Performa PentungScore

Dokumen ini mencatat pekerjaan Sprint 11 untuk aplikasi **PentungScore** (repo `Remi-Scoreboard`): pemantauan performa, optimasi rendering, dan pencegahan kebocoran memori.

- Branch: `anggi/fitur/sprint11-performance`
- Basis: `master` (`c5f5445`)
- Perangkat pengukuran: _diisi setelah pengukuran_
- Jenis build: _Expo Go / development build / release — diisi_
- Tanggal baseline: _diisi_

> Status: Fase A dan Fase B selesai diimplementasikan, termasuk sinkronisasi dengan `master` (revert fitur profil diikuti; entri diagnostik dipindah ke tab Akun). Angka baseline dan sesudah masih menunggu pengukuran nyata di perangkat, bukan estimasi.

## Task 01 — Pemantauan Performa

### Tujuan

Menampilkan FPS, estimasi CPU, dan RAM saat aplikasi berjalan, menyimpan baseline, lalu membandingkannya dengan hasil setelah optimasi.

### Definisi metrik

| Metrik | Sumber | Catatan |
| --- | --- | --- |
| FPS | `requestAnimationFrame` | Jumlah frame dibagi durasi rekaman. |
| Frame time rata-rata / p95 | Delta antar-frame | p95 menunjukkan frame lambat yang tidak terlihat dari rata-rata. |
| Jank | Delta > 1,5 × budget 60 fps | Persentase frame yang melewati ambang. |
| CPU JS (estimasi) | Event-loop lag probe 100 ms | Beban JS main-thread, **bukan** CPU proses native. |
| RAM JS | `performance.memory` (Hermes) | `usedJSHeapSize`, `totalJSHeapSize`, puncak heap. |
| RAM perangkat | `expo-device` | `totalMemory`, `getMaxMemoryAsync()` (Android). |
| Render komponen | `useRenderCount` | Direset saat mulai rekam, di-snapshot saat selesai. |

Untuk CPU/RAM tingkat proses, validasi dilakukan dengan Android Studio Profiler atau Xcode Instruments. Angka dari aplikasi diberi label estimasi agar tidak menyesatkan.

### Implementasi

| File | Fungsi |
| --- | --- |
| `src/perf/metrics.ts` | Perhitungan FPS, jank, CPU estimasi, heap, perbandingan, teks bagikan. |
| `src/perf/runtime.ts` | Perekam global lintas navigasi (rAF + lag probe + sampling heap + auto-stop). |
| `src/perf/store.ts` | Zustand: status rekam, metrik live, baseline/sesudah, persistensi. |
| `src/perf/storage.ts` | Snapshot baseline/sesudah di AsyncStorage. |
| `src/perf/renderStats.ts` | Registry hitungan render per komponen. |
| `src/components/PerfOverlay.tsx` | Pill FPS/CPU/RAM yang tidak menangkap sentuhan. |
| `src/app/performance.tsx` | Layar diagnostik, skenario, tabel perbandingan, bagikan hasil. |
| `src/app/(tabs)/account.tsx` | Pintu masuk “Performa & Diagnostik”. |
| `src/app/_layout.tsx` | Route `/performance` dan overlay global. |

### Cara mengambil baseline

1. Siapkan minimal 4 pemain dan satu sesi berjalan agar skenario dapat diulang.
2. Buka **tab Akun → Performa & Diagnostik**.
3. Pilih skenario **Tur lengkap** dan durasi **20 detik**.
4. Tekan **Mulai Pengukuran**, kembali ke Home, lalu ikuti langkah:
   - scroll daftar sesi/template ±5 detik,
   - buka sesi berjalan,
   - buka modal skor satu pemain dan ketik 5 nilai,
   - buka modal ranking lalu tutup,
   - tunggu sampai rekaman berhenti otomatis.
5. Tekan **Simpan sebagai Baseline**.
6. Catat angka baseline atau tekan **Bagikan** untuk menyalin ringkasan.

Gunakan perangkat, jenis build, skenario, dan durasi yang sama untuk pengukuran “sesudah”. Jangan menghapus data aplikasi di antara kedua pengukuran.

### Hasil baseline

| Metrik | Baseline | Sesudah | Delta |
| --- | --- | --- | --- |
| FPS | _diisi_ | _diisi_ | _diisi_ |
| Frame time rata-rata | _diisi_ | _diisi_ | _diisi_ |
| Frame time p95 | _diisi_ | _diisi_ | _diisi_ |
| Jank | _diisi_ | _diisi_ | _diisi_ |
| CPU JS (estimasi) | _diisi_ | _diisi_ | _diisi_ |
| Heap puncak | _diisi_ | _diisi_ | _diisi_ |
| Total render | _diisi_ | _diisi_ | _diisi_ |

Perangkat: _diisi_  
Build: _diisi_

## Task 02 — Optimasi Rendering

### Rencana optimasi

| Area | Teknik | File |
| --- | --- | --- |
| Tabel skor game | Pecah `GameTable`/sel, `React.memo`, `useMemo` peta pemain & skor, `useCallback` handler, conditional mount modal | `src/app/game/[id].tsx` |
| Modal input skor | `ScoreRow` memo + callback stabil | `src/components/ScoreModal.tsx` |
| Daftar pemain | `PlayerRow` memo + callback stabil | `src/app/(tabs)/players.tsx` |
| Game tersimpan | `SessionRow` memo, `SessionCard` memo, callback stabil | `src/app/(tabs)/saved.tsx`, `src/components/SessionCard.tsx` |
| Home/template | `TemplateCard` memo, `TemplateSection` memo, `onSelect` stabil | `src/app/(tabs)/index.tsx`, `src/components/TemplateSection.tsx` |
| Komponen bersama | Memo `PlayerAvatar`, `RankBadge`, `LocationMap`, `RankingModal` | `src/components/*` |

### Bukti sebelum/sesudah

| Komponen | Render baseline | Render sesudah | Catatan |
| --- | --- | --- | --- |
| `GameScreen` | _diisi_ | _diisi_ | _diisi_ |
| `ScoreModal` | _diisi_ | _diisi_ | _diisi_ |
| `PlayersScreen` | _diisi_ | _diisi_ | _diisi_ |
| `SessionCard` | _diisi_ | _diisi_ | _diisi_ |
| `TemplateSection` | _diisi_ | _diisi_ | _diisi_ |

Bukti tambahan diambil dengan React DevTools Profiler (rekaman commit saat mengetik skor dan menggulir daftar). Langkah dan tangkapan layar: _diisi_.

## Task 03 — Pencegahan Memory Leak

### Audit resource

| Resource | Lokasi | Status |
| --- | --- | --- |
| Timer toast | `src/app/game/[id].tsx` | Bersih — timer dibatalkan saat unmount. |
| Timer navigasi notifikasi + Set ID | `src/notifications/useNotificationBridge.ts` | Bersih — timer dibatalkan, ID dibatasi 50. |
| Async state setelah unmount | `src/hooks/useReverseGeocode.ts` | Bersih — guard mounted. |
| Async state setelah unmount | `src/hooks/useGeofence.ts` | Bersih — guard mounted. |
| Watch position | `src/hooks/useCurrentLocation.ts` | Sudah bersih (aliveRef + cleanup) |
| AbortController + AppState template | `src/api/useSessionTemplates.ts` | Sudah bersih |
| Auth subscription | `src/auth/AuthContext.tsx` | Sudah bersih |
| Listener notifikasi | `src/notifications/useNotificationBridge.ts`, `usePushRegistration.ts` | Sudah bersih (listener dilepas) |
| AppState lifecycle profil | `src/profile/useProfileLifecycle.ts` | Sudah bersih |
| Timeout HTTP | `src/api/http.ts` | Sudah bersih |
| Sampler performa | `src/perf/runtime.ts` | Cleanup rAF, interval, timeout, AppState |

### Uji kebocoran

1. Aktifkan overlay, buka layar Performa, mulai rekam 30 detik.
2. Lakukan navigasi berulang 20×: Home → Game → Saved → Players → Location → kembali.
3. Setelah rekaman selesai, catat heap akhir dan puncak.
4. Ulangi dengan Android Studio Profiler/Xcode Instruments: lakukan beberapa dump heap, pastikan tidak ada pertumbuhan objek/timer yang persisten.
5. Bandingkan heap awal dan akhir setelah navigasi berulang.

Hasil: _diisi_

## Checklist Sprint 11

- [x] Aplikasi dijalankan dan performa awal dapat diukur lewat layar Performa.
- [x] FPS, CPU (estimasi JS), dan RAM ditampilkan lewat overlay dan layar diagnostik.
- [x] Baseline dapat disimpan dan dibandingkan dengan hasil sesudah.
- [x] Komponen yang sering re-render diinstrumentasi dengan render counter (Fase B).
- [ ] Bukti rekaman React DevTools Profiler dilampirkan.
- [x] Optimasi `React.memo`/`useMemo`/`useCallback` diterapkan pada layar utama (Fase B).
- [x] Resource cleanup timer/listener/subscription diterapkan (Fase B).
- [ ] Perbandingan sebelum/sesudah diisi dengan angka perangkat (setelah pengukuran).

## Verifikasi

| Perintah | Status |
| --- | --- |
| `bun run typecheck` | Lulus |
| `bun run lint` | Lulus tanpa error/warning |
| `bun run test` | Lulus — 35 suite, 285 tes |
| `bunx expo export --platform web` | Lulus — bundle web dibuat |

Catatan: pengukuran performa harus dilakukan pada build yang sama untuk baseline dan sesudah. Perubahan jenis build (mis. development → release) membuat perbandingan tidak valid.
