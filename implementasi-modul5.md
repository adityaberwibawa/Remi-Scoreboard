# Implementasi Modul 5 — State Management & Lifecycle

Pemetaan tiga tugas Modul 5 pada **PentungScore**.

| | |
| --- | --- |
| Repo | `adityaberwibawa/Remi-Scoreboard` |
| Library | `zustand ^5.0.15` — `package.json:39` · `@react-native-async-storage/async-storage 2.2.0` — `package.json:9` |
| Verifikasi | `tsc --noEmit` ✔ · `expo lint` ✔ · Jest **17 suite / 143 test** ✔ · `expo export --platform web` ✔ |

---

## Ringkasan status

| # | Tugas Modul 5 | Status | Berkas utama |
| --- | --- | :---: | --- |
| 1 | Global state — satu sumber data untuk Home, Profil, Pengaturan | ✅ | `src/preferences/store.ts`, `src/app/profile.tsx`, `src/app/settings.tsx`, `src/app/(tabs)/index.tsx` |
| 2 | State persistence — AsyncStorage + pemulihan saat aplikasi dibuka | ✅ | `src/preferences/store.ts`, `src/app/_layout.tsx` |
| 3 | App lifecycle — respons foreground/background + cleanup listener | ✅ | `src/hooks/useAppLifecycle.ts`, `src/app/_layout.tsx`, `src/app/settings.tsx` |

---

## 1. Global State — satu sumber data

Satu store Zustand (`usePreferences`) menjadi sumber tunggal untuk data pengguna. Tidak ada salinan nama di masing-masing layar; Home, Profil, dan Pengaturan membaca selector dari store yang sama.

| Lokasi | Peran |
| --- | --- |
| `src/preferences/store.ts:55–82` | Interface + state: `displayName`, `showGreeting`, `autoLockEnabled`, `lastActiveAt` |
| `src/preferences/store.ts:69–75` | `setDisplayName` — validasi lalu tulis ke store |
| `src/preferences/store.ts:76–80` | `setShowGreeting`, `setAutoLockEnabled`, `markActive` |
| `src/app/(tabs)/index.tsx:22–23` | Home membaca `displayName` + `showGreeting` |
| `src/app/(tabs)/index.tsx:35` | Header Home menampilkan `Halo, {displayName}` |
| `src/app/(tabs)/index.tsx:40–58` | Kartu sapaan Home memakai nama yang sama dan membuka Profil |
| `src/app/profile.tsx:29–30,38` | Profil menulis nama lewat `setDisplayName` |
| `src/app/settings.tsx:32–38` | Pengaturan membaca nama, toggle, dan waktu aktif dari store yang sama |
| `src/app/(tabs)/account.tsx:275–306` | Pintu masuk ke layar Profil dan Pengaturan |

Alur uji: ubah nama di **Profil** → `setDisplayName` memperbarui store → kembali ke **Home** → header dan kartu sapaan langsung menampilkan nama baru. Nilai yang terlihat di **Pengaturan** berasal dari selector yang sama.

---

## 2. State Persistence — AsyncStorage

| Lokasi | Peran |
| --- | --- |
| `src/preferences/store.ts:10` | Kunci penyimpanan `pentung.preferences.v1` |
| `src/preferences/store.ts:63–65` | `create()` + middleware `persist()` |
| `src/preferences/store.ts:87–89` | `name` + `version` + `createJSONStorage(() => AsyncStorage)` |
| `src/preferences/store.ts:91–96` | `partialize` — hanya nama, toggle, dan `lastActiveAt` yang disimpan |
| `src/preferences/store.ts:98–115` | `merge` — validasi ulang isi storage sebelum dipakai UI |
| `src/preferences/store.ts:117–124` | `onRehydrateStorage` — set `hydrated: true`, termasuk saat storage gagal dibaca |
| `src/app/_layout.tsx:78` | Root membaca flag `hydrated` |
| `src/app/_layout.tsx:151–156` | Splash ditahan sampai preferensi selesai dipulihkan |
| `src/app/settings.tsx:167` | Keterangan bahwa preferensi dipulihkan sebelum UI tampil |

Data yang **dipertahankan** dan alasannya:

| Data | Media | Alasan |
| --- | --- | --- |
| `displayName`, `showGreeting`, `autoLockEnabled`, `lastActiveAt` | AsyncStorage (via `persist`) | Preferensi UI kecil, harus sama setelah aplikasi dibuka lagi |
| `players`, `sessions` | SQLite | Sumber kebenaran data permainan; sudah punya lapisan DB sendiri |
| Sesi Supabase | AsyncStorage (ciphertext) + SecureStore (kunci) | Token butuh perlindungan tambahan, bukan sekadar preferensi |
| PIN perangkat | SecureStore (hash + salt) | Tidak pernah disimpan mentah dan tidak ikut preferensi UI |

`hydrated` sengaja **tidak** ikut `partialize`: nilainya hanya berlaku untuk sesi berjalan. Bila isi storage rusak, `merge` mengabaikan nama tidak valid dan aplikasi tetap terbuka dengan nilai default.

---

## 3. App Lifecycle — foreground/background

| Lokasi | Peran |
| --- | --- |
| `src/hooks/useAppLifecycle.ts:14–20` | Hook membaca aksi dari store data, auth, dan preferensi |
| `src/hooks/useAppLifecycle.ts:22–35` | `AppState.addEventListener('change', …)` |
| `src/hooks/useAppLifecycle.ts:23–26` | `background` → tandai waktu background (hanya jika auto-lock aktif) |
| `src/hooks/useAppLifecycle.ts:27–33` | `active` → `markActive()`, `checkAutoLock()`, dan `loadAll()` |
| `src/hooks/useAppLifecycle.ts:34–37` | Cleanup `subscription.remove()` + dependency array |
| `src/app/_layout.tsx:95` | Satu listener dipakai root, menggantikan efek `AppState` lama |
| `src/app/settings.tsx:153` | `lastActiveAt` ditampilkan ke pengguna |
| `src/app/settings.tsx:129–137` | Toggle auto-lock mematikan/menghidupkan aksi lifecycle terkait |

Perilaku saat aplikasi kembali ke foreground:

1. `markActive()` menulis waktu ISO terbaru ke store → layar Pengaturan menampilkan "Terakhir Aktif" yang baru.
2. `checkAutoLock()` dijalankan bila auto-lock aktif; bila melewati `AUTO_LOCK_MS` (60 detik), PIN diminta lagi lewat guard root.
3. `loadAll()` memuat ulang pemain dan sesi dari SQLite agar UI konsisten dengan data terbaru.
4. Listener dilepas saat root unmount sehingga tidak ada subscription ganda.

Bila auto-lock dimatikan di Pengaturan, langkah 2 dan penandaan background dilewati, tetapi pencatatan waktu aktif dan penyegaran data tetap berjalan.

---

## Verifikasi

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # expo lint
npm test            # 17 suite / 143 test
npx expo export --platform web
```

Test khusus Modul 5:

| Berkas | Cakupan |
| --- | --- |
| `src/__tests__/preferences.test.ts:23–34` | Validasi nama kosong/pendek/panjang dan perapian spasi |
| `src/__tests__/preferences.test.ts:36–51` | Nama tersimpan di store, nama tidak valid tidak mengubah state |
| `src/__tests__/preferences.test.ts:53–71` | Preferensi ditulis ke AsyncStorage tanpa flag `hydrated` |
| `src/__tests__/preferences.test.ts:73–95` | Rehydrate memulihkan nama, toggle, dan `lastActiveAt` |
| `src/__tests__/preferences.test.ts:97–106` | Nama rusak di storage diabaikan |
| `src/hooks/__tests__/useAppLifecycle.test.tsx:54–63` | Listener didaftarkan sekali dan dilepas saat unmount |
| `src/hooks/__tests__/useAppLifecycle.test.tsx:65–74` | Foreground mencatat waktu aktif, cek auto-lock, dan refresh data |
| `src/hooks/__tests__/useAppLifecycle.test.tsx:76–84` | Background menandai waktu background |
| `src/hooks/__tests__/useAppLifecycle.test.tsx:86–98` | Auto-lock mati → tetap refresh UI tanpa menyentuh state auth |

---

## Catatan penerapan

1. **Satu sumber, dua lapisan penyimpanan.** Preferensi UI memakai AsyncStorage agar ringan dan mudah dipulihkan; data permainan tetap di SQLite agar tidak diduplikasi.
2. **Splash menunggu hidrasi.** Tanpa flag `hydrated`, Home sempat menampilkan nama default sebelum nilai tersimpan masuk.
3. **Validasi saat membaca storage.** Isi AsyncStorage diperlakukan sebagai data tidak tepercaya; `merge` menolak nama di luar 2–30 karakter.
4. **Listener tunggal.** Efek `AppState` lama di root dihapus dan diganti `useAppLifecycle()`; hook lain (lokasi, push, template) tetap memakai listener khusus sesuai domainnya.
5. **Auto-lock tetap kompatibel.** Default `autoLockEnabled: true` mempertahankan perilaku lama (PIN setelah 60 detik di background), dan toggle hanya menambah kontrol pengguna.
