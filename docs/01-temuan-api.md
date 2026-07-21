# Temuan API — Portal Satu Data Sulawesi Selatan

**Tanggal investigasi:** 21 Juli 2026
**Sumber:** https://satudata.sulselprov.go.id/
**Kesimpulan singkat:** API internal **ditemukan**. Tidak perlu Playwright.

---

## 1. robots.txt

```
User-agent: *
Disallow:
```

`Disallow:` kosong artinya **tidak ada larangan crawl** untuk path mana pun.
Tidak ada `Crawl-delay`, jadi jeda 2 detik kita pakai sebagai kebijakan sendiri, bukan karena diwajibkan.

## 2. Cara menemukannya

Isi tab Data/Grafik/Metadata memang tidak ada di HTML mentah — betul seperti disebut briefing.
Namun endpoint-nya **tidak perlu dicari lewat tab Network**: seluruh pemanggilan `$.ajax`
ditulis langsung di blok `<script>` di bagian bawah halaman detail, lengkap dengan URL,
method, dan parameternya. Cukup ambil halaman detail dengan cURL lalu baca skripnya.

Situs dibangun dengan **Laravel + jQuery + DataTables + Chart.js**.

## 3. Daftar endpoint

Semua endpoint di bawah **mengembalikan potongan HTML**, bukan JSON — kecuali
`/dataset/data/grafik` yang mengembalikan array JSON. Jadi "API" di sini adalah
*AJAX partial*, bukan REST JSON API.

Base URL: `https://satudata.sulselprov.go.id`

| # | Endpoint | Method | Parameter | Bentuk response |
|---|---|---|---|---|
| 1 | `/dataset/data` | POST | `_token`, `id`, `tahun`, `semester`, `triwulan`, `bulan` | HTML tabel data + `<select id="tahun">` |
| 2 | `/dataset/metadata` | POST | `_token`, `id` | HTML tabel metadata |
| 3 | `/dataset/grafik` | POST | `_token`, `id`, `tahun` | HTML wadah `<canvas>` grafik |
| 4 | `/dataset/data/grafik` | POST | `_token`, `id`, `tahun` | **JSON** `[labels[], namaSeri[], nilai[]]` |
| 5 | `/dataset/get` | GET | `_token`, `id`, `tahun` | HTML tabel (dipakai saat ganti filter) |
| 6 | `/dataset/unduh_excel/{slug}` | GET | `tahun`, `semester`, `triwulan`, `bulan`, `tipe` | Berkas unduhan (lihat §6) |

### Parameter dan artinya

| Parameter | Arti |
|---|---|
| `_token` | CSRF token Laravel. Ditanam di `<script>` halaman detail sebagai `_token: "..."`. Wajib. |
| `id` | **ID internal numerik dataset**, bukan slug. Contoh: slug `jumlah-pengunjung-tmii` → `id=706`. Ditanam di `<script>` yang sama. |
| `tahun` | Tahun data, mis. `2024`. **Menentukan isi** — lihat §5. |
| `semester`, `triwulan`, `bulan` | Filter periode tambahan. Boleh dikirim kosong. |
| `tipe` | `excel` atau `pdf` pada endpoint unduhan. |

### Header

- `Content-Type: application/x-www-form-urlencoded` (POST biasa, bukan JSON).
- `X-Requested-With: XMLHttpRequest` — kita kirim agar jujur bahwa ini panggilan AJAX.
- `X-CSRF-TOKEN` **tidak dibutuhkan** di header; token cukup dikirim di body sebagai `_token`.

## 4. Apakah bisa dipanggil tanpa cookie/session?

**Tidak.** Ini kunci yang paling penting.

`_token` Laravel hanya sah bila dipasangkan dengan cookie `satudata_sulsel_session`
yang menerbitkannya. Memakai token dari halaman lain tanpa cookie yang cocok akan
ditolak `419 Page Expired`.

**Alurnya wajib berpasangan:**

1. `GET /dataset/detail/{slug}` — simpan cookie **dan** ambil `_token` + `id` dari HTML.
2. POST ke endpoint di atas dengan cookie itu + `_token` itu.

Karena itu `scripts/lib/http.js` punya cookie jar sederhana, dan `02-detail.js`
selalu mengambil halaman detail lebih dulu untuk tiap dataset.

### Uji cURL (kriteria "Selesai bila" Tahap 1)

```bash
UA='SatuDataResearchBot/1.0 (+kontak: jason@pembimbing)'

# 1. Ambil halaman detail, simpan cookie
curl -s -A "$UA" -c cj.txt \
  https://satudata.sulselprov.go.id/dataset/detail/jumlah-pengunjung-tmii > detail.html

# 2. Baca token & id dari HTML
TOKEN=$(grep -oP '_token: "\K[^"]+' detail.html | head -1)
ID=$(grep -oP 'id: "\K\d+' detail.html | head -1)

# 3. Panggil endpoint data
curl -s -A "$UA" -b cj.txt -X POST \
  https://satudata.sulselprov.go.id/dataset/data \
  -d "_token=$TOKEN" -d "id=$ID" -d "tahun=2024" \
  -d "semester=" -d "triwulan=" -d "bulan="
```

Terverifikasi: HTTP 200, berisi tabel data tahun 2024.
Endpoint grafik mengembalikan JSON murni:

```json
[["Pelajar","Mahasiswa","Tamu Lokal","Tamu Asing"],["values"],[0,0,0,0]]
```

## 5. Temuan kritis — parameter `tahun` menentukan ada/tidaknya isi

Bila `tahun` dikirim **kosong**, tabel tetap tampil lengkap dengan nama variabel dan
satuan, tetapi **kolom `Value` seluruhnya berisi `N/A`**. Nilai sebenarnya hanya
muncul bila `tahun` diisi.

Contoh nyata (`jumlah-penghuni-asrama-...`):

| `tahun` dikirim | Isi kolom Value |
|---|---|
| *(kosong)* | `N/A`, `N/A`, `N/A` … |
| `2018` | `N/A`, `N/A`, `N/A` … (tahun itu memang belum ada data) |
| `2024` | `15`, `20`, … (nilai asli) |

**Konsekuensi untuk Tahap 3:** tidak cukup satu request per dataset.
Kita harus loop **satu request per tahun** yang tersedia. Daftar tahun sendiri
hanya muncul di dalam `<select id="tahun">` pada response endpoint `/dataset/data`
— jadi harus dipanggil sekali dengan `tahun` kosong dulu untuk tahu tahun apa saja
yang ada.

Rata-rata 8 tahun per dataset → **±12 request per dataset**
(1 detail + 1 data kosong + 8 data per tahun + 1 grafik + 1 metadata).

## 6. Temuan kritis — berkas "Excel" sebenarnya HTML

`GET /dataset/unduh_excel/{slug}?tipe=excel` menjawab dengan:

```
Content-Type: text/html; charset=UTF-8
Content-Disposition: attachment; filename=Jumlah Pengunjung TMII.xls
```

Isinya `<table border="1" width="100%">…</table>` — **bukan XLSX asli**, bukan pula
XLS biner. Ini trik lama "HTML disamarkan sebagai Excel". Excel dan LibreOffice
tetap membukanya, tapi:

- 4 byte pertamanya bukan `PK` (zip/xlsx) maupun `D0 CF` (OLE2/xls lama);
- pustaka pembaca xlsx seperti `openpyxl` atau `SheetJS` mode ketat akan menolaknya.

Ini persis pola yang briefing minta diperiksa di Tahap 4 — hanya saja penyebabnya
bukan kesalahan kita, melainkan perilaku server sumber. `scripts/03-files.js`
karena itu memeriksa *magic bytes* dan membedakan `html_tabel` (sah untuk situs ini)
dari `HALAMAN_HTML_BUKAN_DATA` (halaman error yang tersimpan salah).

Berkas disimpan dengan ekstensi `.xls` — bukan `.xlsx` — agar jujur soal isinya.

## 7. Halaman daftar tidak memakai API

`/dataset?page=N` dan `/organisasi` dirender penuh di sisi server (HTML biasa).
Tidak ada endpoint JSON di balik pagination maupun pencarian, jadi Tahap 2 memakai
parsing HTML dengan cheerio.

Struktur kartu dataset di `/dataset`:

```html
<a href="/dataset/detail/{slug}" class="...fw-bold">JUDUL
  <span class="badge badge-light">Topik</span>
  <span class="badge badge-warning"><i class="fa fa-eye"></i> 23</span>
</a>
<span class="text-muted fw-bold fs-6">NAMA SKPD</span>
```

### Arti angka di sebelah topik

Briefing meminta kita menebak arti angka itu. **Terjawab pasti, bukan dugaan:**
ikon di dalam badge tersebut adalah `<i class="fa fa-eye">` — ikon "mata".
Jadi angka itu adalah **jumlah dilihat (page view)**, bukan jumlah baris maupun
jumlah unduhan.

Bukti tambahan: `jumlah-pengunjung-tmii` menunjukkan `23` saat crawl indeks, lalu
`25` beberapa jam kemudian setelah kita membuka halamannya beberapa kali —
angkanya naik mengikuti kunjungan.

## 8. Selisih jumlah dengan briefing

| | Briefing | Hasil crawl 21 Juli 2026 | Catatan |
|---|---:|---:|---|
| Dataset | 415 | **416** | Situs sendiri kini menulis `of 416`. Bertambah 1 sejak briefing disusun. |
| Organisasi | 57 | **59** | Lihat di bawah. |
| Halaman | 47 | 47 | Halaman 47 berisi 2 dataset (46×9 + 2 = 416). |

Dari 59 entri organisasi, satu jelas bukan instansi: `kunker=2172187` bernama
`avsgvasy` — tampaknya data uji coba yang tertinggal di produksi. Sisanya 58 adalah
SKPD sungguhan; selisih dari 57 kemungkinan karena penambahan SKPD hasil pemekaran
(mis. `DINAS BINA MARGA DAN BINA KONSTRUKSI` dan `DINAS SUMBER DAYA AIR, CIPTA KARYA
DAN TATA RUANG` yang berdampingan dengan `DINAS PEKERJAAN UMUM DAN TATA RUANG` lama).
Rinciannya ada di `docs/05-laporan-anomali.md`.

## 9. Contoh response

Tersimpan di `docs/contoh-response/`:

| Berkas | Isi |
|---|---|
| `dataset-data.response.html` | Response `/dataset/data` |
| `dataset-metadata.response.html` | Response `/dataset/metadata` |
| `dataset-data-grafik.response.json` | Response JSON `/dataset/data/grafik` |
| `dataset-unduh_excel.response.xls.html` | Berkas unduhan — perhatikan isinya HTML |
| `organisasi-halaman.html` | Halaman `/organisasi` |
| `raw-satu-dataset.json` | Bentuk `raw/{slug}.json` hasil Tahap 3 |

## 10. Catatan kepatuhan

- Investigasi ini memakai **± 20 request** total, semuanya GET/POST baca-saja.
- Tidak ada percobaan login, tidak ada akses halaman admin, tidak ada modifikasi apa pun.
- Tidak pernah menerima HTTP 403 maupun 429. Waktu respons stabil ±1,8 detik.
- User-Agent yang dipakai: `SatuDataResearchBot/1.0 (+kontak: jason@pembimbing)`
  — **ganti alamat email ini** dengan email pembimbing yang sebenarnya di `config.js`
  sebelum crawl penuh dijalankan.
