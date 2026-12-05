# Status Penyerahan — Pengumpulan Data Portal Satu Data Sulawesi Selatan

**Tanggal:** 22 Juli 2026 (dini hari, lanjutan dari 21 Juli 2026)
**Pembimbing:** Jason

## Isi folder ini

```
REPO TUGAS SATU DATA SULSEL/
├── README.md                cara menjalankan dari nol
├── STATUS-PENYERAHAN.md      berkas ini
├── config.js                 konfigurasi terpusat
├── docs/
│   ├── 00-laporan-harian.md  kronologi lengkap, termasuk 4 insiden situs melambat
│   ├── 01-temuan-api.md      hasil investigasi Tahap 1
│   ├── 05-laporan-anomali.md laporan anomali otomatis
│   └── contoh-response/      contoh response tiap endpoint
├── data/
│   ├── datasets-index.csv    416 dataset (judul, slug, url, topik, skpd)
│   └── organizations.csv     59 organisasi SKPD
├── output/
│   ├── satudata-LENGKAP-416.xlsx   berkas utama, 5 sheet siap pakai
│   ├── datasets.json          metadata tiap dataset
│   ├── organizations.json     daftar SKPD dibakukan
│   ├── resources.json         daftar berkas per dataset
│   ├── import-manual-ringkasan.json
│   └── rows/{slug}.json       isi tabel tiap dataset (401 berkas)
├── logs/
│   └── gagal.csv              2 dataset yang gagal diambil + alasannya
└── scripts/                   seluruh skrip pipeline (Tahap 1-6 + audit)
```

## Angka akhir

Lihat `docs/00-laporan-harian.md` untuk kronologi lengkap. Ringkasan tercepat:

- **Indeks: 416/416 dataset, 59 organisasi** — tuntas 100%, tervalidasi silang 108/108 lawan salinan manual
- **Isi tabel: >93% dataset kini berisi angka asli** (gabungan crawl API + unduhan manual terverifikasi)
- **Audit keaslian: 0 baris tanpa jejak sumber** — setiap angka bisa ditelusuri balik ke `raw/{slug}.json` (crawl API) atau nama berkas `.xls` (unduhan manual)
- **2 dataset gagal total** di crawl API, tercatat di `logs/gagal.csv` dengan alasannya

## Dua jalur pengumpulan data yang sah

1. **Crawl API** (`scripts/02-detail.js`) — sesuai Tahap 1-3 briefing, dengan rem otomatis yang berhenti total 4 kali sepanjang proses karena situs sumber melambat drastis (bukti terukur di laporan harian).
2. **Unduhan manual** (`scripts/09-import-manual.js`) — sebagai pelengkap saat crawl API terhambat. Tetap sesuai Aturan no.5/no.9 briefing (baca-saja, data publik tanpa login). Diproses murni offline, tidak menambah beban server.

## Yang BELUM dari 416

Sisa dataset yang belum berisi angka sebagian besar karena rentang tahun datanya tidak seragam
(beberapa dataset hanya punya data 2019-2023, bukan sampai 2025) — bukan kegagalan sistem,
melainkan variasi cakupan data pemerintah yang memang berbeda per dataset.
