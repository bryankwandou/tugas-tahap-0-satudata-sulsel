// ============================================================
// TAHAP 5 (bagian awal) — Cocokkan unduhan manual ke indeks.
//
// files/dari-browser-manual/ berisi ~479 file .xls hasil unduhan manual
// via browser, dinamai pakai JUDUL dataset (bukan slug), dengan duplikat
// bertanda "(1)", "(2)". Skrip ini mencocokkan tiap file ke slug di
// datasets-index.csv lewat normalisasi judul, lalu menyalin hasil yang
// cocok ke files/{slug}.xls (skema penamaan yang dipakai skrip lain).
//
// Tidak menghubungi server sama sekali — murni pencocokan lokal.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import { CONFIG } from '../config.js';
import { bacaCsv, pastikanFolder, catatLog, waktuSekarang } from './lib/util.js';

const SUMBER = 'files/dari-browser-manual';
const LAPORAN = 'logs/pencocokan-manual.csv';

function normalisasi(s) {
  return s
    .toLowerCase()
    .replace(/\.xls$/, '')
    .replace(/\s*\(\d+\)$/, '')          // buang "(1)", "(2)" duplikat
    .replace(/[_/]/g, ' ')
    .replace(/[^\p{L}\p{N} ]/gu, ' ')     // buang tanda baca
    .replace(/\s+/g, ' ')
    .trim();
}

const indeks = bacaCsv(CONFIG.FILE_INDEKS);
const kamusJudul = new Map();
for (const item of indeks) {
  const kunci = normalisasi(item.judul);
  if (!kamusJudul.has(kunci)) kamusJudul.set(kunci, []);
  kamusJudul.get(kunci).push(item.slug);
}

const berkas = fs.readdirSync(SUMBER).filter((f) => f.toLowerCase().endsWith('.xls'));
pastikanFolder(CONFIG.DIR_FILES);

let cocok = 0, gandaSlug = 0, takKetemu = 0;
const takKetemuList = [];

for (const nama of berkas) {
  const kunci = normalisasi(nama);
  const slugs = kamusJudul.get(kunci);

  if (!slugs) {
    takKetemu++;
    takKetemuList.push(nama);
    catatLog(LAPORAN, ['berkas', 'slug', 'status'], { berkas: nama, slug: '', status: 'tidak_ketemu' });
    continue;
  }

  if (slugs.length > 1) gandaSlug++;

  const slug = slugs[0];
  const tujuan = path.join(CONFIG.DIR_FILES, `${slug}.xls`);

  // Jangan timpa kalau sudah ada versi lebih baik (mis. dari skrip 03-files.js)
  if (fs.existsSync(tujuan)) {
    catatLog(LAPORAN, ['berkas', 'slug', 'status'], { berkas: nama, slug, status: 'dilewati_sudah_ada' });
    continue;
  }

  fs.copyFileSync(path.join(SUMBER, nama), tujuan);
  cocok++;
  catatLog(LAPORAN, ['berkas', 'slug', 'status'], { berkas: nama, slug, status: 'tercocokkan' });
}

console.log(`\n=== Selesai ===`);
console.log(`Berkas sumber: ${berkas.length}`);
console.log(`Tercocokkan & disalin: ${cocok}`);
console.log(`Judul dengan >1 slug match (ambil slug pertama): ${gandaSlug}`);
console.log(`Tidak ketemu pasangannya di indeks: ${takKetemu}`);
if (takKetemuList.length) {
  console.log(`\nContoh yang tidak ketemu (maks 10):`);
  takKetemuList.slice(0, 10).forEach((n) => console.log(`  - ${n}`));
}
console.log(`\nLaporan lengkap: ${LAPORAN}`);
