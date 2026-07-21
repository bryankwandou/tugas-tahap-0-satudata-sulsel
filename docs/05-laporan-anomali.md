# Laporan Anomali Kualitas Data

**Dibuat otomatis oleh** `scripts/04-normalize.js`  
**Tanggal:** 2026-07-21  
**Cakupan:** 416 dataset di indeks, 22 sudah punya data mentah, 394 belum.

## Ringkasan

| Jenis anomali | Jumlah kasus |
|---|---:|
| nilai kosong ditulis "N/A" | 875 |
| metadata "kontak_produsen" kosong | 22 |
| metadata "penanggung_jawab" kosong | 22 |
| nilai kosong ditulis " " | 16 |

Total baris data diproses: **4144**.
Dataset yang seluruh nilainya kosong: **0**.

## Rincian dan Contoh Konkret

### nilai kosong ditulis "N/A"

Ditemukan **875 kasus**. Contoh:

- `jumlah-penghuni-asrama-mahasiswa-sulawesi-selatan-di-jabodetabek-dan-sekitarnya (kolom nilai)`
- `jumlah-pengunjung-tmii (kolom nilai)`
- `pengguna-transportasi-perkotaan (kolom nilai)`
- `statistik-lalu-lintas-kargo-bandar-udara-international-sultan-hasanuddin-domestik-dan-international (kolom nilai)`
- `jumlah-data-pemulangan-berdasarkan-daerah-tujuan-dan-rentang-usia (kolom 0-18 Tahun)`
- `jumlah-data-pemulangan-berdasarkan-daerah-tujuan-dan-rentang-usia (kolom 19-55 Tahun)`
- `jumlah-data-pemulangan-berdasarkan-daerah-tujuan-dan-rentang-usia (kolom >55 Tahun)`
- `jumlah-warga-yang-terdaftar-dalam-data-terpadu-kesejahteraan-sosial-dtks-2 (kolom Jiwa)`
- _...dan 867 kasus lain_

### metadata "kontak_produsen" kosong

Ditemukan **22 kasus**. Contoh:

- `jumlah-penghuni-asrama-mahasiswa-sulawesi-selatan-di-jabodetabek-dan-sekitarnya`
- `jumlah-pengunjung-tmii`
- `pengguna-transportasi-perkotaan`
- `statistik-lalu-lintas-kargo-bandar-udara-international-sultan-hasanuddin-domestik-dan-international`
- `jumlah-perempuan-dan-anak-korban-berdasarkan-status-perkawinan`
- `jumlah-data-pemulangan-berdasarkan-daerah-tujuan-dan-rentang-usia`
- `jumlah-warga-yang-terdaftar-dalam-data-terpadu-kesejahteraan-sosial-dtks-2`
- `rekapitulasi-pelayanan-pemeriksaan-laboratorium-berdasarkan-jenis-pemeriksaan-bpjs`
- _...dan 14 kasus lain_

### metadata "penanggung_jawab" kosong

Ditemukan **22 kasus**. Contoh:

- `jumlah-penghuni-asrama-mahasiswa-sulawesi-selatan-di-jabodetabek-dan-sekitarnya`
- `jumlah-pengunjung-tmii`
- `pengguna-transportasi-perkotaan`
- `statistik-lalu-lintas-kargo-bandar-udara-international-sultan-hasanuddin-domestik-dan-international`
- `jumlah-perempuan-dan-anak-korban-berdasarkan-status-perkawinan`
- `jumlah-data-pemulangan-berdasarkan-daerah-tujuan-dan-rentang-usia`
- `jumlah-warga-yang-terdaftar-dalam-data-terpadu-kesejahteraan-sosial-dtks-2`
- `rekapitulasi-pelayanan-pemeriksaan-laboratorium-berdasarkan-jenis-pemeriksaan-bpjs`
- _...dan 14 kasus lain_

### nilai kosong ditulis " "

Ditemukan **16 kasus**. Contoh:

- `data-kerjasama-antar-daerah-dan-data-kerjasama-badan-usaha (kolom satuan)`
- _...dan 15 kasus lain_
