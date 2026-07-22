# Laporan Revisi — Tahap 0: Pengumpulan Data Portal Satu Data Sulsel

**Tanggal:** 22 Juli 2026 · **Sumber:** https://satudata.sulselprov.go.id

---

## TL;DR

Indeks 416 dataset + 59 organisasi tuntas 100%. Isi data terkumpul 401/416 dataset
(96,4%), 399 di antaranya berisi angka numerik, total 454.490 baris. Semua bisa
ditelusuri ke sumbernya (audit: 0 baris tanpa jejak). 15 dataset sisa memang tidak
punya data di rentang tahun tersedia — bukan kegagalan sistem. Deliverable, repo,
dan halaman demo sudah siap diserahkan.

---

## Daily Update

**Task Completed**
- Tahap 1: endpoint API diidentifikasi dan diverifikasi (contoh response tersimpan sebagai bukti).
- Tahap 2: indeks 416 dataset + 59 organisasi terkumpul, tervalidasi silang lawan salinan manual.
- Tahap 3–5: skrip pipeline (detail, unduh berkas, normalisasi, ekspor Excel, audit) selesai dan teruji.
- Isi data: 401/416 dataset terisi (399 berisi angka), 454.490 baris, lewat dua jalur sah (crawl API + unduhan manual).
- Audit keaslian lulus: setiap baris punya jejak ke sumbernya.

**Blocker**
- Situs sumber sempat melambat drastis; crawl dihentikan otomatis 4 kali sesuai aturan (tidak membebani server). Diatasi dengan jalur unduhan manual sebagai pelengkap.
- 2 dataset gagal total di crawl API (tercatat di `logs/gagal.csv` dengan alasannya).

**Next Step / Plan**
- 15 dataset tersisa sudah dicoba di semua tahun 2018–2025 tanpa hasil; direkomendasikan berhenti mengejar karena kemungkinan besar memang tak berdata.
- Siap lanjut ke tahap berikutnya (pemanfaatan data untuk portal demo).

**Help / Support Needed**
- Konfirmasi apakah 15 dataset kosong perlu ditindaklanjuti ke admin portal, atau diterima apa adanya sebagai keterbatasan sumber.

---

## Deliverable (lokasi berkas)

| # | Deliverable | Lokasi | Bukti |
|---|---|---|---|
| 1 | Temuan API (Tahap 1) | `docs/01-temuan-api.md` + `docs/contoh-response/` | 6 contoh response asli |
| 2 | Indeks dataset & organisasi | `data/datasets-index.csv` (416), `data/organizations.csv` (59) | tervalidasi 108/108 |
| 3 | Isi data per dataset | `output/rows/*.json` (401 berkas) | 454.490 baris |
| 4 | Excel gabungan 416 | `output/satudata-LENGKAP-416.xlsx` (5 sheet) | SHA-256 di `docs/hasil-audit-terakhir.txt` |
| 5 | Bukti sumber mentah | `bukti-sumber/raw/` (22), `bukti-sumber/files/` (399) | audit bisa direproduksi |
| 6 | Laporan anomali (Tahap 5) | `docs/05-laporan-anomali.md` | otomatis |
| 7 | Kronologi harian | `docs/00-laporan-harian.md` | termasuk 4 insiden situs melambat |
| 8 | Skrip pipeline lengkap | `scripts/` (Tahap 1–6 + audit) | reproducible |

**Link:**
- GitHub (private): https://github.com/bryankwandou/tugas-tahap-0-satudata-sulsel
- Landing demo: https://satudata-sulsel-tahap0.vercel.app

---

## Kepatuhan aturan briefing

Baca-saja, data publik tanpa login · jeda antar-request wajar · berurutan bukan paralel ·
User-Agent jujur · berhenti otomatis saat situs melambat (aturan no.6, terbukti 4×) ·
GET-only · tidak menyentuh area admin.
