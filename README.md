# satudata-scraper

Pengumpulan data terbuka **Portal Satu Data Sulawesi Selatan**
(https://satudata.sulselprov.go.id) untuk dipakai sebagai *seed data* portal
data daerah versi baru.

Semua data yang diambil adalah **data terbuka pemerintah yang tampil publik
tanpa login**.

---

## Sebelum menjalankan — baca ini

Skrip di sini sengaja dibuat **lambat**. Ada jeda 2 detik di setiap request dan
semuanya berjalan berurutan, tidak pernah paralel. Itu bukan bug dan **jangan
dipercepat** — server yang kita akses milik pemerintah daerah.

Bila server menjawab **HTTP 403 atau 429**, skrip berhenti total dengan kode
keluar `2` dan menampilkan pesan agar lapor ke pembimbing. Jangan jalankan ulang
sebelum berkonsultasi.

Skrip juga punya **rem otomatis** (`ADAPTIF_AKTIF` di `config.js`): kalau waktu
respons server memburuk, jeda antar request otomatis dinaikkan; kalau tetap
parah sampai ambang bahaya, crawl berhenti total sendiri (kode keluar `2`,
sama seperti 403/429) — lihat `docs/00-laporan-harian.md` untuk kronologi
nyata kejadian ini terpakai.

### Dua jalur pengumpulan data yang sah

Situs sumber sempat melambat drastis berkali-kali dalam satu hari, sehingga
crawl API (Tahap 3) tidak selalu bisa berjalan penuh. Sebagai pelengkap yang
tetap sesuai Aturan no.5 dan no.9 (baca-saja, data publik tanpa login), data
juga bisa dikumpulkan lewat **unduhan manual dari browser** (klik tombol
"Download Data" di halaman detail), lalu diproses offline dengan:

```bash
node scripts/09-import-manual.js "<folder unduhan, mis. Downloads>"
```

Skrip ini **tidak mengirim request apa pun ke server** — hanya membaca berkas
`.xls` (HTML tabel, lihat §6) yang sudah ada di disk, mencocokkan ke slug
lewat judul, lalu menggabungkannya ke `output/rows/`. Aman dijalankan
kapan saja, berapa kali saja.

Ganti dulu alamat email di `config.js`:

```js
USER_AGENT: 'SatuDataResearchBot/1.0 (+kontak: EMAIL_PEMBIMBING)',
```

## Kebutuhan

- **Node.js 18 atau lebih baru** (dites di v24). Node 18+ dibutuhkan karena
  skrip memakai `fetch` bawaan.
- Koneksi internet. Tidak perlu database, tidak perlu Python.

## Cara menjalankan dari nol

```bash
# 1. Masuk folder proyek dan pasang dependensi (hanya cheerio)
cd satudata-scraper
npm install

# 2. Tahap 2 — indeks dataset & organisasi   (± 2 menit, 48 request)
npm run indeks

# 3. Tahap 3 — detail + metadata tiap dataset (± 6 jam, ± 5.000 request)
npm run detail

# 4. Tahap 4 — unduh berkas                   (± 20 menit, ± 416 request)
npm run berkas

# 5. Tahap 5 — normalisasi + laporan anomali  (< 1 menit, TANPA request)
npm run normalisasi

# 6. Ekspor ke satu berkas Excel siap serah (< 1 menit, TANPA request)
npm run excel
```

### Mengerjakan sebagian halaman saja

Tahap 3, 4, dan ekspor Excel menerima pemilihan rentang lewat variabel
lingkungan — berguna untuk mencicil pekerjaan:

```bash
HALAMAN=24-36 npm run detail     # semua dataset di halaman 24 s/d 36
MULAI=208 SAMPAI=324 npm run detail   # baris ke-208 s/d 324 di indeks
BATAS=3 npm run detail                # 3 dataset pertama (uji coba)
```

Di PowerShell: `$env:HALAMAN="24-36"; npm run detail`
(hapus lagi dengan `Remove-Item Env:HALAMAN` sebelum menjalankan rentang lain).

### Kalau proses terputus

Tahap 3 dan 4 **resumable**. Cukup jalankan ulang perintah yang sama — dataset
yang berkasnya sudah ada di `raw/` atau `files/` akan dilewati. Tidak ada request
terbuang.

### Menguji dengan sedikit dataset dulu

Sebelum menjalankan Tahap 3 selama berjam-jam, uji dengan beberapa dataset:

```bash
BATAS=3 npm run detail        # Linux/macOS
$env:BATAS=3; npm run detail  # PowerShell
```

Hapus isi `raw/` bila ingin mengulang dari awal.

## Kenapa Tahap 3 selama itu

Setiap dataset butuh **± 12 request**, bukan 1. Penyebabnya: parameter `tahun`
menentukan ada-tidaknya isi data — tanpa tahun, kolom `Value` seluruhnya `N/A`.
Jadi kita harus meminta satu kali per tahun yang tersedia (rata-rata 8 tahun).

Penjelasan lengkap ada di [`docs/01-temuan-api.md`](docs/01-temuan-api.md) §5.

Dengan 416 dataset × 12 request × 2 detik jeda, totalnya ± 6 jam. Sesuai aturan
briefing Bagian 3 no.8, **jalankan setelah pukul 18.00**.

## Struktur folder

```
satudata-scraper/
├── README.md
├── config.js                 SEMUA konfigurasi ada di sini (jeda, UA, path)
├── docs/
│   ├── 01-temuan-api.md      hasil investigasi Tahap 1
│   ├── 05-laporan-anomali.md dibuat otomatis oleh Tahap 5
│   └── contoh-response/      contoh response tiap endpoint
├── scripts/
│   ├── lib/http.js           sesi HTTP: cookie, jeda, retry, stop 403/429
│   ├── lib/util.js           CSV, folder, teks
│   ├── 01-index.js           Tahap 2
│   ├── 02-detail.js          Tahap 3
│   ├── 03-files.js           Tahap 4
│   ├── 04-normalize.js       Tahap 5
│   ├── 05-excel.js           ekspor .xlsx siap serah
│   ├── 00-cek-situs.js       pemeriksa kesehatan situs (dipakai otomatis)
│   ├── 06-tunggu-lalu-crawl.js  cek berkala, crawl otomatis saat situs pulih
│   ├── 07-validasi.js        validasi silang indeks vs tempelan manual
│   ├── 08-audit-keaslian.js  buktikan asal-usul tiap kolom di Excel
│   └── 09-import-manual.js   impor berkas .xls hasil unduhan browser (offline)
├── data/                     CSV indeks           (dicommit)
├── raw/                      JSON mentah          (TIDAK dicommit)
├── files/                    berkas unduhan       (TIDAK dicommit)
├── output/                   hasil akhir siap pakai
└── logs/                     catatan gagal & unduhan
```

`raw/` dan `files/` masuk `.gitignore` sesuai briefing Bagian 7 — diserahkan
terpisah lewat drive.

## Keluaran akhir

| Berkas | Isi |
|---|---|
| `data/datasets-index.csv` | 416 baris: slug, judul, url, topik, skpd, jumlah_dilihat |
| `data/organizations.csv` | 59 baris: kunker, nama, jumlah_dataset, url |
| `raw/{slug}.json` | response MENTAH apa adanya — **jangan diedit manual** |
| `files/{slug}.xls` | berkas unduhan dari situs |
| `output/organizations.json` | daftar SKPD yang sudah dibakukan namanya |
| `output/datasets.json` | metadata tiap dataset + relasi ke organisasi |
| `output/resources.json` | daftar berkas per dataset |
| `output/rows/{slug}.json` | isi tabel tiap dataset, semua tahun digabung |
| `output/satudata-sulsel.xlsx` | seluruh hasil dalam satu berkas Excel (5 sheet) |
| `logs/gagal.csv` | dataset yang gagal diambil + alasannya |
| `logs/unduhan.csv` | slug, nama berkas, ukuran, jenis, status |

### Bentuk satu baris di `output/rows/{slug}.json`

```json
{
  "kode": null,
  "variabel": "Tamu Lokal",
  "nilai": 3251,
  "nilai_asli": "3.251",
  "satuan": "Orang",
  "tahun": 2024
}
```

`nilai` sudah dibersihkan jadi angka atau `null`; `nilai_asli` menyimpan tulisan
aslinya supaya hasil pembersihan selalu bisa ditelusuri balik.

### Isi `output/satudata-sulsel.xlsx`

| Sheet | Isi |
|---|---|
| `Dataset` | judul, slug, url — persis format contoh yang diminta |
| `Dataset Lengkap` | + topik, SKPD, kunker, deskripsi, satuan, frekuensi, tahun, dibuat/diperbarui |
| `Isi Data` | seluruh baris tabel semua dataset, sudah dibersihkan |
| `Organisasi` | daftar SKPD + kode kunker |
| `Berkas` | daftar berkas unduhan + ukurannya |

## Mengubah logika parsing

Kalau hasil parsing ternyata salah, **jangan crawl ulang.** Perbaiki
`scripts/04-normalize.js` lalu jalankan `npm run normalisasi` — skrip itu hanya
membaca `raw/` dari disk dan tidak menyentuh server sama sekali. Inilah alasan
kita menyimpan response mentah.

## Aturan yang ditegakkan di kode

| Aturan briefing | Di mana ditegakkan |
|---|---|
| Jeda 1–2 detik antar request | `lib/http.js` — `jeda()` di blok `finally`, selalu jalan |
| Berurutan, tidak paralel | Semua request pakai `await` dalam loop biasa |
| User-Agent jujur | `config.js` → `USER_AGENT` |
| Berhenti total saat 403/429 | `lib/http.js` → `ServerMenolakError`, tidak pernah di-retry |
| Hanya GET/POST baca | Tidak ada endpoint tulis yang dipanggil |
| Cukup satu kali crawl | Tahap 3 & 4 resumable; Tahap 5 murni offline |
| Konfigurasi terpusat | `config.js` |
