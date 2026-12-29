<p align="center">
  <img src="assets/icon.png" alt="Ikon RemiScore" width="140" />
</p>

# RemiScore

Papan skor remi untuk dimainkan bersama di satu meja. Aplikasi mobile (Android/iOS) dan web berbasis Expo, dirancang **offline-first**: pemain, sesi permainan, dan preferensi disimpan lokal di perangkat. Akun cloud, template sesi dari server, dan notifikasi push bersifat opsional; aplikasi tetap bisa dipakai penuh tanpa internet dan tanpa akun.

![Tampilan beranda RemiScore](docs/screenshot-home.png)

## Daftar isi

- [Fitur](#fitur)
- [Tech stack](#tech-stack)
- [Alur aplikasi dan rute](#alur-aplikasi-dan-rute)
- [Struktur proyek](#struktur-proyek)
- [Menjalankan aplikasi](#menjalankan-aplikasi)
- [Test dan pemeriksaan](#test-dan-pemeriksaan)
- [Backend dan Supabase](#backend-dan-supabase)
- [Build dan rilis](#build-dan-rilis)
- [Keamanan dan privasi](#keamanan-dan-privasi)
- [Batasan platform](#batasan-platform)
- [Dokumen terkait](#dokumen-terkait)

## Fitur

### Pencatatan skor

- Sesi permainan untuk 2 sampai 6 pemain dengan ronde tanpa batas.
- Input skor per pemain lewat stepper, edit skor per sel, dan hapus ronde terakhir (undo).
- Target skor opsional (50 sampai 5000, step 50; preset 100/250/500/1000). Pemenang terdeteksi otomatis saat target tercapai.
- Klasemen dan peringkat (total sama mendapat peringkat sama), penanda pemimpin dan dealer.
- Reset sesi ke ronde 1, selesai lebih awal, dan hapus sesi.
- Riwayat sesi tersimpan dengan pencarian dan filter status.

### Pemain dan template sesi

- Daftar pemain tetap dengan avatar inisial berwarna atau foto dari galeri, suit (♠ ♥ ♦ ♣), statistik main/menang, dan pengaturan dealer.
- Template sesi dimuat dari endpoint `/api/templates` dengan cache SQLite: tampil dari cache lebih dulu, memperbarui saat online, dan memuat ulang otomatis ketika koneksi kembali atau aplikasi aktif lagi.
- Tanpa `EXPO_PUBLIC_API_URL`, template memakai 6 contoh lokal sehingga aplikasi tetap berfungsi; template server yang belum lengkap juga dilengkapi contoh lokal.
- Saat pertama dibuka dan database lokal masih kosong, aplikasi mengisi data contoh (8 pemain, 7 sesi dengan ronde dan skor, 1 area geofence, 6 riwayat transisi) agar langsung siap dipamerkan. Data yang sudah ada tidak ditimpa dan pengisian hanya terjadi sekali.

### Lokasi dan geofence

- Peta Leaflet (OpenStreetMap) di dalam WebView pada native dan versi web pada browser.
- Tentukan area bermain (titik dan radius), lihat alamat hasil reverse geocode, serta simpan zona.
- Catat riwayat masuk/keluar area (maksimal 200 event) dan kirim notifikasi lokal saat transisi terdeteksi, termasuk monitoring geofence latar belakang pada development build.

### Keamanan (PIN dan biometrik)

- PIN 6 digit bersifat opsional dan bisa diatur, diubah, atau dihapus dari **Pengaturan → Keamanan**.
- PIN tidak pernah disimpan mentah: hanya hash SHA-256 dari `salt:pin` dengan salt acak 16 byte, diverifikasi memakai perbandingan timing-safe.
- Lima percobaan gagal memicu lockout 30 detik yang berlipat hingga 8 menit; aplikasi terkunci ulang setelah 60 detik di latar belakang.
- Biometrik opsional (sidik jari/wajah) hanya bisa aktif bila PIN aktif dan hardware tersedia. Menghapus PIN selalu membersihkan data biometrik lokal.
- Saat PIN aktif dan terkunci, semua rute termasuk deep link dan target notifikasi ditahan di layar `/unlock`. Reset kunci menghapus PIN tanpa memaksa pengguna membuat PIN baru.

### Akun cloud opsional

- Masuk atau daftar lewat Supabase Auth dari tombol di tab **Akun** (`/sign-in`). Tanpa akun, semua fitur lokal tetap berjalan.
- Cadangkan dan pulihkan snapshot pemain serta sesi ke backend `/api/sync`. Snapshot divalidasi sebelum ditulis ke SQLite.
- Logout tetap berada di aplikasi dan tidak menghapus data lokal atau PIN.
- Sesi Supabase disimpan terenkripsi AES-256-CTR: kunci enkripsi di SecureStore (Keychain/Keystore), ciphertext di AsyncStorage.

### Notifikasi

- Push remote melalui Expo Push Service dan backend (`/api/push/register`, `/api/push/send`), dengan payload yang dipetakan ke route internal yang tervalidasi. Memerlukan development build; Expo Go di Android tidak mendukung push remote sejak SDK 53.
- Notifikasi lokal untuk transisi area geofence dan pengingat **Malam Minggu** tiap Sabtu pukul 19.00 (switch di **Pengaturan → Notifikasi**, tanpa akun).
- Tap notifikasi diarahkan ke layar tujuan setelah data lokal siap dan PIN terbuka.

### Pengaturan

- Nama tampilan yang sama dipakai di Home dan Akun.
- Target skor bawaan untuk permainan baru.
- Kartu Keamanan untuk PIN dan biometrik.
- Kartu Notifikasi untuk push akun, notifikasi uji, dan pengingat Malam Minggu.

## Tech stack

| Lapisan | Teknologi |
| --- | --- |
| UI dan navigasi | Expo SDK 58, React Native 0.88, React 19, Expo Router (file-based di `src/app/`) |
| State | Zustand (`useStore`, `useUserStore`, `useAuth`, `useNotificationStore`) |
| Penyimpanan lokal | `expo-sqlite` (`pentungscore.db`), AsyncStorage, `expo-secure-store` |
| Keamanan | `expo-crypto` (SHA-256 dan salt), `expo-local-authentication`, `aes-js` |
| Backend klien | `@supabase/supabase-js` dan klien REST `fetch` sendiri (`src/api/`, `src/auth/accountApi.ts`) |
| Lokasi | `expo-location`, `expo-task-manager`, Leaflet 1.9.4 via `react-native-webview` |
| Notifikasi | `expo-notifications`, Expo Push Service |
| Media | `expo-image-picker`, `expo-file-system` |
| Bahasa | TypeScript (`strict`) |
| Test | Jest, `jest-expo`, React Native Testing Library |
| Backend | Vercel Functions (Node.js 20+, tanpa dependency runtime) dan Supabase Postgres/Auth |

## Alur aplikasi dan rute

Saat boot, aplikasi memuat font, data lokal SQLite, dan status PIN tanpa menunggu sesi Supabase. Guard root hanya menangani kunci PIN lokal: jika PIN aktif dan terkunci, pengguna diarahkan ke `/unlock`; jika tidak, aplikasi langsung terbuka ke beranda. Akun Supabase tidak menjadi gerbang aplikasi.

| Rute | Layar |
| --- | --- |
| `/(tabs)/index` | Beranda: lanjutkan sesi berjalan, daftar template, aksi cepat |
| `/(tabs)/saved` | Riwayat sesi dengan pencarian dan filter |
| `/(tabs)/players` | Kelola pemain tetap |
| `/(tabs)/location` | Peta dan area geofence |
| `/(tabs)/account` | Akun, cadangan cloud, pulihkan data |
| `/create` | Buat permainan baru |
| `/game/[id]` | Papan skor, input/edit ronde, klasemen |
| `/settings` | Pengaturan aplikasi |
| `/sign-in` | Masuk atau daftar akun (opsional) |
| `/(auth)/setup` | Atur atau ubah PIN |
| `/(auth)/unlock` | Kunci PIN dan reset kunci |

Logika skor dan validasi murni ada di `src/scoring.ts` dan diuji unit. Data permainan ditulis lewat Zustand store (`src/store.ts`) ke SQLite (`src/db.ts`), sedangkan preferensi pengguna dipersist ke AsyncStorage lewat `src/userStore.ts`.

## Struktur proyek

```text
.
├── src/
│   ├── app/                 # rute Expo Router (tabs, auth, public, game, settings)
│   ├── api/                 # klien REST template, DTO, error, mock, cache
│   ├── auth/                # PIN, biometrik, Supabase Auth, akun API, guard rute
│   ├── components/          # komponen UI (tombol, sheet, kartu skor, peta, dll.)
│   ├── hooks/               # lokasi, jaringan, lockout, reverse geocode
│   ├── location/            # Leaflet, geofence task/state, util koordinat
│   ├── notifications/       # push, izin, routing, bridge, pengingat mingguan
│   ├── sync/                # validasi snapshot cadangan cloud
│   ├── __tests__/           # test store, komponen, dan alur layar
│   ├── auth/__tests__/      # test auth, guard, penyimpanan sesi
│   ├── db.ts                # skema dan CRUD SQLite
│   ├── store.ts             # Zustand store data permainan
│   ├── userStore.ts         # preferensi pengguna (AsyncStorage)
│   ├── scoring.ts           # total, ranking, validasi, aturan target
│   ├── types.ts             # model data pemain, sesi, ronde, geofence
│   ├── photo.ts             # util foto avatar
│   └── theme.ts             # token warna, font, radius, target sentuh
├── backend/                 # Vercel Functions API dan SQL Supabase
│   ├── api/                 # /api/me, /api/sync, /api/templates, /api/push/*
│   ├── lib/                 # auth bearer, db, http, push
│   ├── supabase/            # skema dan migrasi SQL
│   └── README.md            # detail endpoint dan deploy backend
├── assets/                  # ikon aplikasi dan aset Expo
├── docs/                    # baseline performa
├── DESIGN.md                # keputusan desain dan token visual
├── AGENTS.md                # panduan kontribusi dan agen
├── app.json                 # konfigurasi Expo dan config plugin
├── eas.json                 # profil build EAS (preview, production)
├── jest.config.js           # konfigurasi Jest (preset jest-expo)
└── package.json
```

## Akun demo

Login cloud bersifat opsional; semua fitur lokal tetap berjalan tanpa akun. Untuk mencoba fitur akun dan cadangan cloud, gunakan:

| Role | Email | Password |
| --- | --- | --- |
| Pengguna | demo@demo.com | demo1234 |

Aplikasi tidak membedakan peran admin dan pengguna biasa.

## Menjalankan aplikasi

### Prasyarat

- Node.js 20 atau lebih baru.
- Bun 1.4+ (disarankan; repo memakai `bun.lock` dan `bunfig.toml`), atau npm.
- Expo Go di perangkat untuk fitur dasar, atau development build untuk push notification, biometrik penuh, dan geofence latar belakang.

### Langkah

```sh
bun install
cp .env.example .env   # opsional; biarkan kosong untuk mode lokal
bunx expo start
```

Atau jalankan target tertentu:

```sh
bun run android
bun run ios
bun run web
```

Tanpa `.env`, aplikasi berjalan dalam mode lokal: template memakai data mock, fitur akun/cloud nonaktif, dan semua data tetap tersimpan di perangkat.

### Variabel lingkungan

| Variabel | Wajib | Efek |
| --- | --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` | Tidak | URL proyek Supabase. Bersama anon key mengaktifkan login, daftar, dan cadangan cloud. |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Tidak | Anon/publishable key Supabase. Aman ada di klien; jangan pernah memakai secret key di sini. |
| `EXPO_PUBLIC_API_URL` | Tidak | Base URL backend Vercel. Kosong berarti template memakai mock lokal dan fitur cloud/push backend nonaktif. |

`.env` tidak di-commit (lihat `.gitignore`). Profil build EAS di `eas.json` sudah membawa nilai publik untuk preview dan production.

## Test dan pemeriksaan

```sh
bun run typecheck     # tsc --noEmit
bun run lint          # expo lint
bun run test          # jest
bun run verify        # typecheck + lint + test
```

Untuk menjalankan test secara serial: `npx jest --runInBand`. Repo menyertakan hook pre-commit di `.githooks/pre-commit` yang menjalankan `npm run verify`; aktifkan dengan `git config core.hooksPath .githooks`.

## Backend dan Supabase

Backend berada di folder `backend/` dan berjalan sebagai Vercel Functions tanpa dependency runtime tambahan. Ringkasan endpoint:

| Method | Path | Fungsi |
| --- | --- | --- |
| `GET` | `/api/me` | Validasi access token Supabase dan ambil profil |
| `GET` | `/api/templates` | Daftar template sesi (publik) |
| `GET` / `PUT` | `/api/sync` | Ambil atau simpan cadangan pemain dan sesi |
| `POST` / `GET` / `DELETE` | `/api/push/register` | Kelola token Expo Push perangkat |
| `POST` | `/api/push/send` | Kirim notifikasi ke perangkat sendiri atau admin |

Langkah singkat:

1. Buat proyek Supabase, lalu jalankan file SQL di `backend/supabase/` sesuai urutan pada `backend/README.md`.
2. Deploy folder `backend` ke Vercel (Root Directory: `backend`) dengan env server-side `SUPABASE_URL` dan `SUPABASE_SECRET_KEY`; opsional `EXPO_ACCESS_TOKEN` dan `PUSH_ADMIN_SECRET`.
3. Isi variabel `EXPO_PUBLIC_*` di `.env` untuk pengembangan atau di `eas.json` untuk build.

Detail lengkap, contoh payload notifikasi, dan catatan migrasi ada di [`backend/README.md`](backend/README.md).

## Build dan rilis

- Build cloud memakai EAS CLI:

  ```sh
  bunx eas-cli build --profile preview     # APK internal
  bunx eas-cli build --profile production  # APK Android
  bunx eas-cli submit
  ```

- Rilis APK (khusus mobile): unduh [`app.apk`](https://github.com/adityaberwibawa/Remi-Scoreboard/releases/latest) versi terbaru di halaman GitHub Releases. Bundle web pratinjau (`web-dist.zip`) tersedia di rilis yang sama.
- Folder `android/` dan `ios/` dihasilkan otomatis (Continuous Native Generation). Jangan diedit manual; ubah konfigurasi native lewat `app.json` dan config plugin.
- Perubahan ikon, splash, atau konfigurasi native perlu rebuild. Perubahan JavaScript bisa dikirim lewat EAS Update.
- Identitas aplikasi: nama `RemiScore`, slug `pentungscore`, scheme `remiscore`, package Android `com.nba.remiscoreboard`.

## Keamanan dan privasi

- PIN hanya disimpan sebagai hash dan salt; PIN mentah tidak pernah ditulis ke penyimpanan atau dikirim ke jaringan.
- Data biometrik lokal dihapus saat PIN dihapus; biometrik tidak dapat dipakai tanpa PIN aktif.
- Data pemain, sesi, dan pengaturan berada di perangkat dan tidak bergantung pada sesi Supabase.
- Sesi Supabase dienkripsi AES-256-CTR dengan kunci di SecureStore pada native. Di web, penyimpanan memakai fallback `localStorage` tanpa enkripsi tambahan sehingga hanya cocok untuk preview/development.
- Payload route dari notifikasi dibatasi ke route internal yang dikenal; URL eksternal dan skema lain diabaikan.
- Secret backend (`SUPABASE_SECRET_KEY`, `PUSH_ADMIN_SECRET`) hanya untuk server dan tidak boleh masuk ke variabel `EXPO_PUBLIC_*`.

## Batasan platform

- **Expo Go:** aplikasi dasar dan notifikasi lokal berjalan. Push notification remote tidak tersedia di Expo Go Android sejak SDK 53; listener token push dan geofence latar belakang memerlukan development build (`bunx expo run:android` atau `eas build --profile development`).
- **Web:** peta memakai Leaflet, SQLite berjalan via wasm, dan penyimpanan aman memakai fallback `localStorage`. Biometrik, push notification, geofence latar belakang, dan pengingat mingguan tidak tersedia di web.
- **Peta:** Leaflet dan tile OpenStreetMap dimuat dari internet sehingga peta membutuhkan koneksi.

## Video marketing

- Instagram (publik): https://www.instagram.com/reel/DhLGP1tNFy2/
- Halaman pameran: https://gitkarya.rajatransform.com

## Dokumen terkait

- [`DESIGN.md`](DESIGN.md) - alasan keputusan desain, palet, tipografi, dan aturan UI.
- [`backend/README.md`](backend/README.md) - dokumentasi API, Supabase, dan deploy backend.
- [`docs/performance-baseline.md`](docs/performance-baseline.md) - baseline performa dan skenario pengukuran.
- [`AGENTS.md`](AGENTS.md) - panduan teknis untuk kontributor dan agen.

## Lisensi

Lisensi MIT. Lihat [`LICENSE`](LICENSE).
