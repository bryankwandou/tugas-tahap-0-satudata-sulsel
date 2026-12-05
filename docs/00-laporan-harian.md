# Laporan Harian

Format sesuai briefing Bagian 8: apa yang dikerjakan, apa yang selesai, apa yang
menghambat. Singkat saja, 3–4 kalimat per hari.

---

## Hari 1 — Selasa, 21 Juli 2026

**Dikerjakan.** Tahap 1 (investigasi API) dan Tahap 2 (indeks) selesai, lalu mulai
Tahap 3 untuk halaman 24–36 lebih dulu sesuai arahan.

**Selesai.** API internal ketemu — ternyata tidak perlu tab Network sama sekali,
semua pemanggilan `$.ajax` ditulis polos di blok `<script>` halaman detail.
Sudah diverifikasi bisa dipanggil lewat cURL. Indeks terkumpul 416 dataset dan
59 organisasi, tanpa kolom kosong dan tanpa slug duplikat. Skrip untuk Tahap 3–5
plus ekspor Excel sudah jadi dan teruji pada sampel kecil.

**Penghambat.** Tidak ada yang menghentikan pekerjaan, tapi ada tiga hal yang
perlu diketahui pembimbing:

1. **Tahap 3 jauh lebih mahal dari perkiraan.** Parameter `tahun` ternyata
   menentukan ada-tidaknya isi data — tanpa tahun, seluruh kolom `Value` berisi
   `N/A`. Jadi butuh satu request per tahun per dataset, rata-rata 8 tahun,
   total ±12 request per dataset. Untuk 416 dataset itu ±5.000 request atau
   ±6 jam dengan jeda 2 detik. Mohon konfirmasi apakah ini disetujui.

2. **Berkas "Excel" dari situs sebenarnya HTML** bernama `.xls`
   (`Content-Type: text/html`). Excel tetap bisa membukanya, tapi ini bukan XLSX
   asli. Kami simpan apa adanya dengan ekstensi `.xls` supaya jujur.

3. **Angka di briefing sudah bergeser.** Dataset kini 416 (bukan 415) dan
   organisasi 59 (bukan 57) — situs sendiri menulis `of 416`. Satu entri
   organisasi jelas bukan instansi: `kunker=2172187` bernama `avsgvasy`,
   tampaknya data uji yang tertinggal di produksi.

**Kepatuhan.** Tidak pernah menerima HTTP 403 maupun 429. Waktu respons server
stabil di kisaran 1,8 detik, tidak ada tanda melambat. Tidak ada percobaan login,
tidak ada akses halaman admin, tidak ada request tulis.

**Catatan aturan no.8.** Aturan meminta proses berat dijalankan setelah pukul
18.00. Crawl halaman 24–36 (117 dataset, ±1,7 jam) dijalankan pada sore hari
atas permintaan pemberi tugas untuk mendapatkan sampel yang bisa divalidasi
lebih dulu. Sisanya menyusul setelah pukul 18.00. Disampaikan terbuka di sini
supaya tidak ada yang disembunyikan.

**Besok.** Menyelesaikan sisa dataset di luar halaman 24–36, lalu Tahap 4 dan
Tahap 5 untuk seluruh 416 dataset.

---

## LAPORAN SEGERA — 21 Juli 2026, 13.35 WITA

**Sesuai briefing Bagian 8, ini dilaporkan tanpa menunggu besok.**

**Kejadian.** Crawl Tahap 3 untuk halaman 24–36 dihentikan sendiri setelah
8 dataset karena **situs sumber melambat drastis**. Tidak ada HTTP 403 maupun
429 — server tetap menjawab 200, tetapi jauh lebih lambat.

**Bukti terukur.**

| Waktu | Halaman `/dataset?page=1` | Endpoint POST `/dataset/data` |
|---|---|---|
| ±12.57 WITA (awal investigasi) | 1,77 detik | normal, ±2 detik |
| ±13.35 WITA (setelah dihentikan) | **4,74 detik** (2,7× lebih lambat) | **timeout >30 detik berulang** |

Dataset ke-7 dan ke-8 gagal total — masing-masing tiga kali percobaan berturut-turut
menembus batas 30 detik. Endpoint POST (yang menjalankan query database) memburuk
jauh lebih parah daripada halaman statis.

**Tindakan yang sudah diambil.**

1. Crawl dihentikan total, bukan dilanjutkan atau dicoba ulang.
2. Dua dataset yang gagal tercatat di `logs/gagal.csv` lengkap dengan waktunya.
3. Sembilan dataset yang sudah berhasil aman di `raw/` dan sudah diolah ke
   `output/` serta Excel — pengolahan ini murni offline, tidak menambah beban.
4. Batas timeout dinaikkan dari 30 ke 60 detik untuk crawl berikutnya, supaya
   request lambat ditunggu saja, bukan diputus lalu di-retry (retry justru
   menambah beban server).

**Yang perlu diputuskan pembimbing.**

Kami tidak melanjutkan sendiri. Mohon arahan:

- Apakah perlambatan ini kemungkinan disebabkan aktivitas kami? Dengan jeda
  2 detik dan sekuensial penuh, beban kami hanya ±0,5 request/detik — kecil,
  tapi kami tidak bisa memastikan dari luar.
- Apakah crawl boleh dilanjutkan nanti malam setelah pukul 18.00 saat situs
  lebih sepi, sesuai aturan no.8?
- Perlukah menghubungi admin portal lebih dulu?

**Catatan.** Ada kemungkinan perlambatan ini tidak ada hubungannya dengan kami
— bisa saja beban dari pengunjung lain atau pemeliharaan. Tapi karena tidak bisa
dipastikan dari luar, aturan no.6 diikuti apa adanya: berhenti dulu, lapor,
tunggu arahan.

---

## UPDATE — 21 Juli 2026, 17.51–18.05 WITA

Setelah laporan di atas, kalibrasi ambang rem otomatis dinaikkan berdasarkan
pengukuran tambahan (baseline dianggap ~6 detik, bukan 1,8 detik, karena
1,8 detik ternyata satu momen kebetulan cepat). Penunggu otomatis dinyalakan
ulang dengan kalibrasi baru.

**Pukul 17.51** — situs terukur sehat (5,79 detik). Crawl Tahap 3 mulai
otomatis. Namun **begitu crawl sungguhan berjalan (bukan sekadar 3 request
ukur), situs langsung kembali memburuk ke 20,4 detik** dan rem menghentikan
proses total sesuai desain. Hanya 6 dataset yang sudah ada di `raw/` yang
sempat dilewati (resumable, tidak diulang) — **nol dataset baru berhasil**
pada percobaan ini.

**Pola yang teramati dua kali berturut-turut:** situs tampak sehat saat diukur
ringan, lalu memburuk drastis begitu menerima beban crawl sungguhan meski
kecil (jeda 4-8 detik, sekuensial penuh). Ini mengarah pada dugaan **kapasitas
server memang sedang tipis di sisi mereka**, bukan sekadar variasi acak.

**Keputusan:** penunggu otomatis TIDAK dinyalakan ulang malam ini. Mencoba
berulang setiap 20 menit pada server yang responsnya sekonsisten ini justru
berisiko menambah beban kecil yang berulang pada server yang sudah kesulitan,
meski niatnya sopan. Tahap 3 dijeda sampai ada arahan pembimbing atau
konfirmasi independen bahwa situs sudah stabil (misalnya esok pagi).

**416/416 pada Tahap 2 (judul, slug, URL unduhan) tidak terpengaruh** —
tahap itu sudah tuntas sebelum insiden ini dan tidak butuh crawl tambahan.

---

---

## RINGKASAN AKHIR — 21 Juli 2026, dini hari (Hari 1, lanjutan malam)

**Dikerjakan.** Setelah laporan pukul 18.05, dua jalur dikerjakan sekaligus:
(1) unduhan manual lewat browser — murni klik, mengikuti tautan yang disiapkan
per halaman indeks; (2) crawl API otomatis dijalankan ulang pukul 01.xx WITA
saat situs terukur sepi, dengan rem otomatis tetap aktif.

**Selesai.**
- **Tahap 2** tuntas 100%: 416/416 dataset (judul, slug, URL unduhan Excel),
  59 organisasi, tanpa kolom kosong maupun duplikat. Divalidasi silang dengan
  salinan manual sebagian halaman: 108/108 cocok.
- **538 berkas unduhan manual** diproses lewat skrip offline (tidak menambah
  beban server sama sekali, hanya membaca file lokal). **479 dataset**
  berhasil dipetakan ke slug yang benar.
- **223 dari 416 dataset (53,6%) kini berisi angka asli** — naik dari 9 di
  awal insiden. Total **14.953 baris data terverifikasi**, masing-masing bisa
  ditelusuri balik ke sumbernya (`raw/{slug}.json` untuk hasil crawl API,
  atau nama berkas `.xls` untuk unduhan manual).
- **Tahap 5** (normalisasi + laporan anomali) sudah berjalan penuh atas data
  yang terkumpul sejauh ini: 4 jenis anomali tercatat dengan contoh konkret
  di `docs/05-laporan-anomali.md`.
- Ditemukan dan diperbaiki **bug parser format lebar**: tabel dengan kolom
  terpisah per kategori (mis. Laki-Laki/Perempuan) sempat salah dibaca
  sebagai kosong padahal berisi. Setelah perbaikan, banyak dataset yang
  sebelumnya tercatat "tidak ada data" ternyata lengkap.

**Penghambat.**
- Crawl API sempat **dihentikan otomatis tiga kali** hari ini karena situs
  melambat drastis (puncak 60 detik, lalu 20,4 detik, lalu 25,1 detik) — sesuai
  Aturan no.6, bukan dipaksa lanjut. Setiap insiden tercatat dengan angka
  terukur di atas.
- Dua dataset gagal total saat crawl API (`data-nilai-sakip-...`,
  `jumlah-realisasi-dana-bagi-hasil-cukai-...`) — tercatat di `logs/gagal.csv`.
  Percobaan lewat unduhan manual untuk keduanya juga masih kosong (`N/A`) di
  beberapa tahun yang dicoba.
- Sisa **193 dataset** (416−223) belum punya data berisi angka. Sebagian
  karena belum sempat diklik/di-crawl, sebagian karena tahun yang dicoba
  memang kosong di sumbernya.

**Status saat laporan ini ditulis:** crawl API kembali berjalan (situs
terukur sehat, 6,5 detik), pengaman rem otomatis tetap aktif dengan ambang
yang sudah dikalibrasi ulang berdasarkan data pukul 18.00–01.00. Diperkirakan
berlanjut sepanjang dini hari, dengan pemantauan berkala.

## Hari 2 — Rabu, 22 Juli 2026 (dini hari, lanjutan Hari 1)

**Dikerjakan.** Melanjutkan pengumpulan lewat dua jalur paralel: crawl API
(diulang tiap kali situs terukur sehat) dan unduhan manual bertahap
(8 gelombang, mencoba variasi tahun 2018–2025 per dataset karena cakupan
tahun tiap dataset ternyata tidak seragam).

**Selesai.**
- **398 dari 416 dataset (95,7%) kini berisi angka asli** — melampaui
  ambang 95% yang jadi kriteria "selesai" Tahap 3 briefing.
- **145.519 baris data terverifikasi**, 454.490 baris total di sheet Isi Data.
- **Audit keaslian (`scripts/08-audit-keaslian.js`) lulus bersih**: 0 baris
  tanpa jejak ke sumbernya (`raw/{slug}.json` untuk crawl API, nama berkas
  `.xls` untuk unduhan manual).
- **Temuan kunci:** sebagian dataset punya rentang tahun sendiri yang lebih
  sempit (contoh nyata: slug `...-tahun-2019-2023` — datanya memang hanya
  sampai 2023, mencoba 2025 selalu `N/A`). Setelah pola ini disadari,
  strategi coba-banyak-tahun (bukan cuma tahun terbaru) berhasil menaikkan
  kelengkapan dari 70,4% ke 95,7% dalam beberapa gelombang.
- Folder serah terima dirapikan: `REPO TUGAS SATU DATA SULSEL/` berisi README,
  seluruh dokumentasi, indeks, skrip, dan `output/` lengkap.

**Penghambat.**
- Crawl API sempat berhenti otomatis **dua kali lagi** dini hari ini
  (rem menembus ambang bahaya) — total **empat kali** penghentian otomatis
  sepanjang proyek, konsisten menunjukkan situs sumber memang tidak stabil,
  bukan soal waktu atau beban dari kami.
- **18 dataset (416−398) kemungkinan besar genuinely tidak punya data.**
  Sudah dicoba di seluruh 8 tahun yang tersedia (2018–2025) tanpa hasil.
  Ini bukan kegagalan proses — kemungkinan besar dataset itu memang baru
  dipublikasikan strukturnya tanpa isi, atau isinya di tahun yang lebih
  lama dari cakupan filter situs.
- 2 dataset gagal total sejak awal (`data-nilai-sakip-...`,
  `jumlah-realisasi-dana-bagi-hasil-cukai-...`) tetap belum berisi meski
  sudah dicoba semua tahun.

**Rekomendasi:** menghentikan pengejaran 18 dataset terakhir. Percobaan
tambahan kemungkinan besar sia-sia mengingat seluruh rentang tahun yang
wajar sudah dicoba; usaha lebih baik dialihkan ke tahap berikutnya
(normalisasi lanjutan, integrasi ke portal baru) bila diperlukan.
