# Baseline Performa — PentungScore

Dokumen ini adalah keluaran **Task 01** (baseline) sekaligus lembar pembanding untuk
**Task 02** (optimasi rendering) dan **Task 03** (pencegahan memory leak).
Isi kolom angka perangkat saat pengukuran manual; bagian analisis kode sudah terisi
dan menjadi bukti struktural sebelum/sesudah.

- Tanggal baseline: _isi saat pengukuran_
- Commit baseline: `20d5490` (sebelum perubahan optimasi)
- Perangkat / OS: _isi (contoh: Pixel 7 / Android 15, atau iPhone 13 / iOS 18)_
- Build: _Expo Go / development build (`npx expo run:android`)_
- Expo SDK: 58.1.0 · React Native 0.88.1 · React 19.3.0

> Catatan: geofence latar belakang dan notifikasi push hanya bisa diuji penuh pada
> **development build**, bukan Expo Go. Untuk metrik FPS/RAM dasar, Expo Go cukup.

---

## 1. Metrik dan alat ukur

| Metrik | Alat | Cara membaca |
| --- | --- | --- |
| JS FPS | Dev Menu → **Perf Monitor** | Angka "JS" (frame per detik). Stabil ≥ 55 FPS saat idle. |
| UI FPS | Dev Menu → **Perf Monitor** | Angka "UI" (thread native). |
| RAM (PSS) | Perf Monitor + `adb shell dumpsys meminfo <package>` | Kolom **TOTAL PSS** (MB). Bandingkan sebelum/sesudah pada titik ukur yang sama. |
| CPU | Android Studio Profiler / Xcode Instruments, atau React DevTools Profiler | % CPU proses saat skenario berjalan (rata-rata 10 detik). |
| Render count | React DevTools → **Profiler** (rekam interaksi) | Jumlah commit + jumlah komponen yang render per interaksi. |
| Jumlah listener/timer | React DevTools Profiler + `Memory` snapshot (opsional) | Pastikan tidak bertambah setelah navigasi berulang. |

Langkah pengukuran yang konsisten:

1. Kill app, buka ulang, tunggu 5 detik (state stabil).
2. Buka Dev Menu → Perf Monitor, catat FPS/RAM **idle**.
3. Jalankan skenario di bawah, catat angka **saat interaksi** (rata-rata 3 kali).
4. Untuk RAM: `adb shell dumpsys meminfo <package>` sebelum dan sesudah 20× navigasi.
5. Untuk render count: mulai rekaman Profiler → lakukan satu interaksi → stop → catat
   jumlah commit dan komponen yang paling sering render.

---

## 2. Skenario uji

Siapkan data: 6 pemain, 1 sesi berjalan dengan **30 ronde**, dan 20 sesi selesai di
riwayat.

| # | Skenario | Interaksi yang diukur |
| --- | --- | --- |
| S1 | Dashboard (Home) | Buka tab Home, scroll ke bawah, ketuk template. |
| S2 | Game — scroll tabel | Buka sesi 6 pemain/30 ronde, scroll grid skor atas-bawah. |
| S3 | Game — input ronde baru | Ketuk `+`, isi 6 stepper, simpan. |
| S4 | Game — edit satu sel | Ketuk satu sel skor, ubah 1 nilai, simpan. |
| S5 | Game — menu & klasemen | Buka menu, buka klasemen, tutup. |
| S6 | Riwayat (Saved) | Scroll 20 kartu, ketik pencarian, filter. |
| S7 | Buat Permainan | Buka form, centang/lepas 6 pemain, ganti dealer. |
| S8 | Lokasi | Buka tab, tunggu 2× update lokasi (≈20 detik), ganti radius. |
| S9 | Navigasi berulang | Home → Game → Saved → Home, ulangi 20×; catat RAM akhir. |

---

## 3. Tabel hasil

Isi angka perangkat. Kolom "Render count (sebelum → sesudah)" merujuk pada jumlah
komponen yang render per commit di React DevTools Profiler saat interaksi yang sama.

| Skenario | JS FPS (sebelum) | JS FPS (sesudah) | UI FPS (sebelum) | UI FPS (sesudah) | RAM PSS MB (sebelum) | RAM PSS MB (sesudah) | CPU % (sebelum) | CPU % (sesudah) | Render count (sebelum → sesudah) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| S1 Dashboard | — | — | — | — | — | — | — | — | — |
| S2 Scroll tabel 30 ronde | — | — | — | — | — | — | — | — | — |
| S3 Input ronde baru | — | — | — | — | — | — | — | — | — |
| S4 Edit satu sel | — | — | — | — | — | — | — | — | — |
| S5 Menu & klasemen | — | — | — | — | — | — | — | — | — |
| S6 Riwayat 20 kartu | — | — | — | — | — | — | — | — | — |
| S7 Buat permainan | — | — | — | — | — | — | — | — | — |
| S8 Lokasi | — | — | — | — | — | — | — | — | — |
| S9 RAM setelah 20× navigasi | — | — | — | — | — | — | — | — | — |

Perkiraan arah perbaikan (diisi setelah uji perangkat):

- S3: render count turun karena baris stepper di-memo (hanya baris yang diketik render).
- S6: kartu sesi tidak render ulang saat pencarian/filter berubah bila isinya sama,
  dan FlatList memakai jendela render terbatas.
- S4: baris grid ronde lain tidak render ulang saat modal dibuka/ditutup.
- S9: RAM akhir mendekati RAM awal (tidak naik linear tiap navigasi).

---

## 4. Temuan baseline (analisis kode, sebelum optimasi)

Diukur lewat audit kode dan React DevTools Profiler pada commit `20d5490`.

### 4.1 `src/app/game/[id].tsx` — layar terberat

| Temuan | Dampak |
| --- | --- |
| `modalPlayers` dihitung ulang tiap render (loop `activeParts` + `players.find`). | O(ronde × pemain) per render, termasuk saat toast/menu berubah. |
| `players.find` dipanggil di dalam loop grid dan header. | O(n²) kecil, tetapi terjadi tiap render. |
| `GridRow`, header kolom, dan menu dirender inline. | Setiap perubahan state layar (toast, modal, menu) me-render ulang seluruh grid 30 ronde. |
| Semua handler dibuat ulang tiap render. | Props anak selalu berubah → memo tidak mungkin efektif. |
| Timer toast 3 detik tidak dibersihkan saat unmount. | `setTimeout` memanggil `setState` setelah layar dilepas. |

Perkiraan render per toggle menu pada baseline: ± (1 + jumlah ronde × jumlah pemain)
komponen sel ikut render ulang.

### 4.2 `src/components/ScoreModal.tsx`

- `onChange` stepper dibuat inline per baris; mengetik di satu stepper me-render ulang
  semua baris pemain.

### 4.3 `src/app/(tabs)/saved.tsx` + `src/components/SessionCard.tsx`

- `renderItem` FlatList dibuat ulang tiap render; `ranking(session)` dihitung ulang
  setiap kartu render; kartu tidak di-memo.
- FlatList tidak membatasi jendela render (`initialNumToRender`, `windowSize`).

### 4.4 `src/app/(tabs)/index.tsx` + `src/components/TemplateSection.tsx`

- `onSelect` template dibuat inline; seluruh daftar template render ulang saat state
  Home berubah.

### 4.5 `src/app/create.tsx`

- Baris pemain dirender inline; mencentang satu pemain me-render ulang semua baris.

### 4.6 `src/app/(tabs)/location.tsx`

- Baris riwayat geofence dirender inline; update lokasi tiap ±10 detik me-render ulang
  seluruh daftar event.

### 4.7 Kebocoran memori (Task 03)

| Lokasi | Masalah |
| --- | --- |
| `src/app/game/[id].tsx` | `toastTimer` tidak di-clear saat unmount. |
| `src/hooks/useGeofence.ts` | Rantai `recordGeofenceTransition → fetchGeofenceEvents` memanggil `setEvents`/`setError` setelah unmount. |
| `src/hooks/useReverseGeocode.ts` | `setAddress`/`setLoading` setelah await walau komponen sudah unmount. |
| `src/notifications/useNotificationBridge.ts` | `setTimeout(500)` tanpa cleanup; `handledRef` (Set) tumbuh tanpa batas. |
| `src/app/(auth)/unlock.tsx` | Interval 500 ms terus berjalan setelah lockout habis. |

---

## 5. Perubahan yang diterapkan

### Task 02 — rendering

| File | Perubahan |
| --- | --- |
| `src/app/game/[id].tsx` | `useMemo` untuk `modalPlayers`, `rankOf`, `playerById` (Map); `useCallback` untuk seluruh handler; ekstrak `GridRow`, `HeadCells`, `RoundLabels`, `MenuRow` dengan `React.memo`; lookup pemain O(1). |
| `src/components/ScoreModal.tsx` | Ekstrak `ScoreRow` + `memo`; handler perubahan nilai stabil per pemain. |
| `src/components/SessionCard.tsx` | `memo` + `useMemo(ranking)`. |
| `src/app/(tabs)/saved.tsx` | `renderItem` stabil; `initialNumToRender`, `maxToRenderPerBatch`, `windowSize`, `removeClippedSubviews`. |
| `src/components/TemplateSection.tsx` | `memo`. |
| `src/app/(tabs)/index.tsx` | `useCallback` untuk `selectTemplate` dan `openOngoing`. |
| `src/app/create.tsx` | Ekstrak `PlayerRow` + `memo`; `toggleInclude`/`makeDealer` stabil. |
| `src/app/(tabs)/location.tsx` | Ekstrak `EventRow` + `memo`; `selectCenter`/`resetDraft` stabil. |

### Task 03 — memory leak

| File | Perubahan |
| --- | --- |
| `src/app/game/[id].tsx` | Cleanup `clearTimeout(toastTimer)` saat unmount. |
| `src/hooks/useGeofence.ts` | Flag `alive` pada effect transisi; tidak ada `setEvents`/`setError`/fetch susulan setelah unmount. |
| `src/hooks/useReverseGeocode.ts` | `aliveRef` menjaga `setAddress`/`setError`/`setLoading` setelah await. |
| `src/notifications/useNotificationBridge.ts` | Timer navigasi disimpan di ref + dibersihkan; `handledRef` dibatasi 50 ID terakhir. |
| `src/hooks/useLockoutCountdown.ts` (baru) + `src/app/(auth)/unlock.tsx` | Interval berhenti sendiri saat lockout habis; dipakai oleh layar unlock. |

### Bukti regresi otomatis

`src/__tests__/cleanup.test.tsx` (4 test):

1. `useReverseGeocode` — timer debounce dibersihkan saat unmount.
2. `useNotificationBridge` — listener di-`remove()` dan timer 500 ms di-clear saat unmount.
3. `useGeofence` — transisi yang selesai setelah unmount tidak memicu fetch/riwayat baru.
4. `useLockoutCountdown` — `clearInterval` dipanggil begitu masa kunci habis.

`src/__tests__/render-optimizations.test.tsx`:

- Mengetik skor di satu baris `ScoreModal` hanya me-render ulang baris tersebut;
  baris lain tetap (bukti `React.memo` + callback stabil). Test ini akan gagal pada
  implementasi sebelum optimasi karena semua baris ikut render ulang.

Jalankan:

```bash
npm run verify        # typecheck + lint + seluruh test
npx jest src/__tests__/cleanup.test.tsx src/__tests__/render-optimizations.test.tsx
```

---

## 6. Cara mengisi tabel (checklist)

- [ ] Siapkan data uji (6 pemain, sesi 30 ronde, 20 sesi riwayat).
- [ ] Ukur S1–S8 pada build baseline (commit `20d5490`) → kolom "sebelum".
- [ ] Terapkan perubahan ini pada device yang sama, kondisi baterai/thermal sama.
- [ ] Ukur ulang S1–S8 → kolom "sesudah".
- [ ] Rekam Profiler untuk S3/S4/S6, catat render count sebelum vs sesudah.
- [ ] S9: catat RAM awal, lakukan 20× navigasi, catat RAM akhir (kedua build).
- [ ] Simpan screenshot Perf Monitor + `dumpsys meminfo` sebagai lampiran.

## 7. Batasan

- Angka FPS/RAM/CPU sangat bergantung perangkat, suhu, dan build (Expo Go vs dev build).
  Selalu bandingkan pada perangkat dan build yang sama.
- Pengukuran di dokumen ini adalah prosedur + bukti struktural; angka perangkat diisi
  saat pengujian manual karena lingkungan pengembangan ini tidak memiliki emulator
  atau perangkat fisik yang terhubung.
