# DESIGN.md — PentungScore

Catatan alasan keputusan desain. Sumber teknis token ada di `src/theme.ts`.

## Karakter produk

PentungScore adalah papan skor remi untuk dimainkan bersama di satu meja. Pengguna memegang ponsel sambil kartu di tangan, sering mengetuk cepat di sela giliran, dan kadang bermain di ruangan redup atau malam. Karena itu tampilan harus tenang, angka mudah dipindai, dan setiap kontrol bisa dijangkau jempol.

## Dial

- **ENERGY — rendah–sedang.** Fokus utama adalah angka skor dan giliran. Aksen hijau (`#34D399`) hanya untuk aksi utama, status aktif, dan umpan balik sukses; emas (`#F5C842`) untuk pemimpin/dealer; merah (`#F87171`) untuk bahaya/pentung. Tidak ada dekorasi ramai yang bersaing dengan skor.
- **RHYTHM — padat dan teratur.** Kartu adalah unit utama. Jarak mengikuti skala 4/8/12/16/24; tabel skor rapat agar beberapa ronde terlihat sekaligus, sementara formulir dan sheet memakai jarak longgar untuk mencegah salah ketuk.
- **MOTION — minimal dan fungsional.** Hanya umpan balik tekan (meredup), transisi modal bawaan, dan perubahan state yang langsung terlihat. Tidak ada animasi loop, parallax, atau dekorasi bergerak. Gerak tidak pernah menjadi satu-satunya penanda state.

## Palet dan tema gelap

Palet tunggal gelap:

| Token | Nilai | Peran |
|---|---|---|
| `base` | `#101415` | Latar layar |
| `card` | `#1A1F22` | Kartu dan sheet |
| `raised` | `#232A2E` | Isian input, tombol sekunder, sel |
| `border` | `#2C353A` | Batas dekoratif kartu/tabel |
| `controlBorder` | `#6B7680` | Batas input dan kontrol interaktif (≥3:1 terhadap base, card, raised) |
| `ink` | `#F2F4F3` | Teks utama |
| `muted` | `#9AA5AD` | Teks sekunder |
| `accent` | `#34D399` | Aksi utama, status aktif |
| `onAccent` | `#052E22` | Teks di atas aksen |
| `gold` | `#F5C842` | Pemimpin, dealer, sorotan |
| `danger` | `#F87171` | Bahaya, nilai minus |
| `rank` | `#5F6A73` | Latar badge peringkat non-juara (5.01:1 dengan `ink`) |

**Tema gelap dikunci dengan sengaja (R-21), bukan karena default.** Permainan berlangsung di meja kartu, sering di ruangan redup atau malam. Layar terang di depan meja menyilaukan pemain lain dan menurunkan adaptasi mata terhadap kartu; permukaan gelap dengan angka terang menjaga fokus pada skor tanpa kilau. `app.json` memakai `userInterfaceStyle: "dark"` agar elemen native (keyboard, dialog sistem) tidak tiba-tiba terang. Bila kelak aplikasi dipakai sebagai papan skor luar ruangan siang hari, alasan ini tidak lagi berlaku dan toggle tema terang/gelap perlu ditambahkan.

Kontras teks memenuhi AA (≥4.5:1 untuk teks normal): `ink`, `muted`, `accent`, `gold`, dan `danger` terhadap `base`/`card`/`raised`; `rank` terhadap `ink` 5.01:1 (sebelumnya `#6B7680` hanya 4.20:1). Batas kontrol memakai `controlBorder` (`#6B7680`) yang lolos 3:1 di ketiga permukaan, sedangkan `border` tetap untuk garis dekoratif agar tampilan tidak terlalu ramai.

## Tipografi

- **Inter (400/500/600/700)** untuk teks antarmuka, label, dan isi. Alasan: netral dan sangat terbaca pada ukuran kecil di layar gelap, mendukung banyak bobot untuk hierarki tanpa berganti keluarga, serta tidak membawa karakter yang bertabrakan dengan angka skor.
- **Space Grotesk 700** untuk judul, skor, dan angka utama. Alasan: bentuk geometrisnya punya karakter papan skor yang ringan dan sedikit playful, cocok dengan permainan kartu santai, dan tetap jelas pada ukuran besar. Inter saja terasa generik; Space Grotesk saja melelahkan untuk paragraf. Kombinasi ini memberi suara visual yang khas tanpa mengorbankan keterbacaan.

Ukuran minimum teks tabel adalah 11px (label `#`/`pts`/peringkat) dan teks isi utama 11–15px. Judul layar 17–20px.

## Tata letak, radius, dan target sentuh

- Lebar konten maksimum 720px dan rata tengah di tablet/lanskap, kecuali tabel skor layar game yang melebar penuh (edge-to-edge); semua ronde ditampilkan dan halaman yang menggulir, bukan tabel di dalam tabel.
- Skala radius: `sm` 8, `md` 12, `lg` 16, `full` 999.
- Target sentuh minimum 44×44px untuk semua kontrol (termasuk `hitSlop`), mengikuti `MIN_TOUCH`.
- Sheet modal memakai `ScrollView` dan `maxHeight` persentase agar tetap bisa digulir di layar pendek/lanskap.
- Fokus dan umpan balik tekan memakai perubahan opacity (`PressedStyle` 0.7) atau state disabled yang eksplisit; status tidak pernah disampaikan lewat warna semata (selalu ada teks, ikon, atau `accessibilityState`).

## Suara UI

Bahasa Indonesia ringkas dan langsung. Tanpa emoji dekoratif, tanpa em dash di teks antarmuka, tanpa gradient atau bayangan dekoratif. Tombol memakai kata kerja yang jelas (`Mulai Permainan`, `Terapkan Avatar`) dan dialog destruktif selalu meminta konfirmasi.
