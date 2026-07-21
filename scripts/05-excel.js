// ============================================================
// TAHAP 6 (tambahan) — Ekspor ke Excel
//
// Menggabungkan seluruh hasil menjadi satu berkas .xlsx siap serah.
// Membaca output/ dan data/ dari disk — TIDAK ADA REQUEST KE SERVER.
//
// Sheet "Dataset" sengaja dibuat persis seperti contoh yang diminta:
// tiga kolom judul | slug | url, tanpa tambahan apa pun. Sheet lain
// berisi data yang lebih kaya untuk keperluan seed portal baru.
//
// Pemakaian:
//   node scripts/05-excel.js                 semua dataset yang ada di output/
//   HALAMAN=24-36 node scripts/05-excel.js   hanya halaman 24 sampai 36
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { CONFIG } from '../config.js';
import { bacaCsv, pastikanFolder, pilihRentang, jalankan } from './lib/util.js';

const BERKAS_KELUARAN = process.env.KELUARAN
  ?? path.join(CONFIG.DIR_OUTPUT, 'satudata-sulsel.xlsx');

// Akhiran parameter unduhan, persis seperti yang dihasilkan tombol
// "Download Data" di situs. Nilai `undefined` bukan salah ketik: JavaScript
// situs memang mengirim kata itu apa adanya saat pilihan tahun belum dimuat.
const PARAM_UNDUH = '?tahun=undefined&semester=undefined&triwulan=undefined&bulan=undefined&tipe=excel';

/** URL unduh Excel untuk satu dataset. */
const urlUnduh = (slug) =>
  `${CONFIG.BASE_URL}/dataset/unduh_excel/${slug}${PARAM_UNDUH}`;

/** URL halaman detail (untuk dibaca manusia). */
const urlDetail = (slug) => `${CONFIG.BASE_URL}/dataset/detail/${slug}`;

/** Buat sheet dari daftar objek, dengan header tebal dan baris beku. */
function buatSheet(wb, nama, kolom, baris) {
  const ws = wb.addWorksheet(nama, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = kolom;
  ws.addRows(baris);

  ws.getRow(1).font = { bold: true };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8E8E8' } };
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: kolom.length } };

  // Baris judul/deskripsi panjang lebih enak dibaca kalau dibungkus.
  for (const c of kolom) {
    if (c.width >= 40) ws.getColumn(c.key).alignment = { wrapText: true, vertical: 'top' };
  }
  return ws;
}

jalankan(async () => {
  pastikanFolder(CONFIG.DIR_OUTPUT);

  const indeksTerpilih = pilihRentang(bacaCsv(CONFIG.FILE_INDEKS));
  const dalamLingkup = new Set(indeksTerpilih.map((r) => r.slug));

  const bacaJson = (n) => {
    const f = path.join(CONFIG.DIR_OUTPUT, n);
    return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : [];
  };

  const datasets = bacaJson('datasets.json').filter((d) => dalamLingkup.has(d.slug));
  const resources = bacaJson('resources.json').filter((r) => dalamLingkup.has(r.dataset_slug));
  const organizations = bacaJson('organizations.json');

  // Hanya dataset yang datanya benar-benar sudah diambil.
  const terambil = datasets.filter((d) => d.status === 'ok');

  const wb = new ExcelJS.Workbook();
  wb.creator = 'satudata-scraper';
  wb.created = new Date();

  // ---- Sheet 1: persis format contoh ----
  // Kolom `url` berisi TAUTAN UNDUH EXCEL, bukan halaman detail.
  // Slug diambil dari href asli halaman, BUKAN dari judul yang disambung
  // tanda hubung — 20,4% di antaranya berbeda dan akan 404 kalau ditebak
  // dari judul. Lihat scripts/07-validasi.js untuk buktinya.
  buatSheet(wb, 'Dataset',
    [
      { header: 'judul', key: 'judul', width: 55 },
      { header: 'slug', key: 'slug', width: 55 },
      { header: 'url', key: 'url', width: 95 },
    ],
    indeksTerpilih.map((d) => ({ judul: d.judul, slug: d.slug, url: urlUnduh(d.slug) })));

  // ---- Sheet 2: versi lengkap ----
  buatSheet(wb, 'Dataset Lengkap',
    [
      { header: 'judul', key: 'judul', width: 50 },
      { header: 'slug', key: 'slug', width: 45 },
      { header: 'url unduh excel', key: 'url', width: 95 },
      { header: 'url halaman detail', key: 'url_detail', width: 70 },
      { header: 'topik', key: 'topik', width: 18 },
      { header: 'organisasi (SKPD)', key: 'organisasi', width: 45 },
      { header: 'kunker', key: 'kunker', width: 12 },
      { header: 'deskripsi', key: 'deskripsi', width: 60 },
      { header: 'satuan', key: 'satuan', width: 14 },
      { header: 'frekuensi', key: 'frekuensi', width: 14 },
      { header: 'tahun tersedia', key: 'tahun', width: 30 },
      { header: 'jumlah baris', key: 'baris', width: 12 },
      { header: 'baris berisi nilai', key: 'berisi', width: 15 },
      { header: 'jumlah dilihat', key: 'dilihat', width: 13 },
      { header: 'dibuat', key: 'dibuat', width: 19 },
      { header: 'diperbarui', key: 'diperbarui', width: 19 },
      { header: 'halaman indeks', key: 'halaman', width: 13 },
    ],
    indeksTerpilih.map((idx) => {
      const d = datasets.find((x) => x.slug === idx.slug) ?? {};
      const m = d.metadata ?? {};
      return {
        judul: idx.judul, slug: idx.slug,
        url: urlUnduh(idx.slug),
        url_detail: urlDetail(idx.slug),
        topik: d.topik ?? idx.topik.toLowerCase(),
        organisasi: d.organisasi ?? idx.skpd,
        kunker: d.organisasi_kunker ?? '',
        deskripsi: d.deskripsi ?? '',
        satuan: m.satuan_dataset ?? '',
        frekuensi: m.frekuensi_pengambilan_data ?? '',
        tahun: (d.tahun_tersedia ?? []).join(', '),
        baris: d.jumlah_baris ?? 0,
        berisi: d.jumlah_baris_berisi ?? 0,
        dilihat: Number(idx.jumlah_dilihat) || 0,
        dibuat: m.dataset_dibuat ?? '',
        diperbarui: m.dataset_diperbarui ?? '',
        halaman: Number(idx.halaman),
      };
    }));

  // ---- Sheet 3: isi seluruh tabel data ----
  // Diambil dari SEMUA dataset dalam lingkup yang punya rows/{slug}.json —
  // bukan hanya yang berstatus 'ok' (hasil crawl API). Berkas rows/ juga
  // terisi oleh unduhan manual (Tahap 6), jadi memfilter status='ok' saja
  // membuang data nyata yang sudah didapat lewat unduhan manual.
  const isiData = [];
  for (const d of indeksTerpilih) {
    const meta = datasets.find((x) => x.slug === d.slug);
    const f = path.join(CONFIG.DIR_OUTPUT, 'rows', `${d.slug}.json`);
    if (!fs.existsSync(f)) continue;
    for (const r of JSON.parse(fs.readFileSync(f, 'utf8'))) {
      isiData.push({
        slug: d.slug, judul: d.judul, organisasi: meta?.organisasi ?? d.skpd,
        kode: r.kode ?? '', variabel: r.variabel ?? r.kategori ?? '',
        nilai: r.nilai, nilai_asli: r.nilai_asli ?? '',
        satuan: r.satuan ?? '', tahun: r.tahun ?? '',
        sumber: r._sumber === 'unduhan_manual' ? 'unduhan_manual' : 'crawl_api',
      });
    }
  }
  buatSheet(wb, 'Isi Data',
    [
      { header: 'slug', key: 'slug', width: 45 },
      { header: 'judul dataset', key: 'judul', width: 45 },
      { header: 'organisasi', key: 'organisasi', width: 40 },
      { header: 'kode', key: 'kode', width: 12 },
      { header: 'variabel', key: 'variabel', width: 45 },
      { header: 'nilai', key: 'nilai', width: 14 },
      { header: 'nilai asli', key: 'nilai_asli', width: 14 },
      { header: 'satuan', key: 'satuan', width: 14 },
      { header: 'tahun', key: 'tahun', width: 9 },
      { header: 'sumber', key: 'sumber', width: 14 },
    ], isiData);

  // ---- Sheet 4: organisasi ----
  buatSheet(wb, 'Organisasi',
    [
      { header: 'kunker', key: 'kunker', width: 14 },
      { header: 'nama SKPD', key: 'nama', width: 60 },
      { header: 'jumlah dataset', key: 'jumlah_dataset', width: 15 },
      { header: 'url filter', key: 'url', width: 60 },
    ],
    organizations.map((o) => ({
      kunker: o.kunker, nama: o.nama, jumlah_dataset: o.jumlah_dataset,
      url: `${CONFIG.BASE_URL}/dataset?kunker=${o.kunker}`,
    })));

  // ---- Sheet 5: berkas unduhan ----
  buatSheet(wb, 'Berkas',
    [
      { header: 'slug', key: 'dataset_slug', width: 45 },
      { header: 'nama berkas', key: 'nama_berkas', width: 45 },
      { header: 'format', key: 'format', width: 20 },
      { header: 'ukuran (byte)', key: 'ukuran_byte', width: 14 },
      { header: 'tersedia lokal', key: 'tersedia_lokal', width: 14 },
      { header: 'url unduh', key: 'url_unduh', width: 75 },
    ], resources);

  fs.mkdirSync(path.dirname(BERKAS_KELUARAN), { recursive: true });
  await wb.xlsx.writeFile(BERKAS_KELUARAN);

  console.log('=== Ekspor Excel selesai ===');
  console.log(`Berkas       : ${BERKAS_KELUARAN}`);
  console.log(`Dataset      : ${indeksTerpilih.length} baris (terambil penuh: ${terambil.length})`);
  console.log(`Isi Data     : ${isiData.length} baris`);
  console.log(`Organisasi   : ${organizations.length} baris`);
  console.log(`Berkas       : ${resources.length} baris`);
});
