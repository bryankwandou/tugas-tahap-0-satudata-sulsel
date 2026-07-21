// ============================================================
// TAHAP 6 (tambahan) — Impor berkas unduhan manual.
//
// Situs sumber sedang kepayahan, jadi crawl otomatis Tahap 3-4 dijeda.
// Tapi berkas .xls (=HTML tabel, lihat docs/01-temuan-api.md) yang sudah
// diunduh MANUAL lewat browser boleh dipakai — itu tetap data situs asli,
// hanya cara mengambilnya beda. Skrip ini membaca folder berisi berkas
// itu, mencocokkan tiap berkas ke slug via judul, mem-parsing tabelnya,
// dan menghasilkan output/rows/{slug}.json + ringkasan kelengkapan.
//
// TIDAK ADA REQUEST KE SERVER SAMA SEKALI.
//
//   node scripts/09-import-manual.js "E:\Download"
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import * as cheerio from 'cheerio';
import { CONFIG } from '../config.js';
import { bacaCsv, rapikan, pastikanFolder, jalankan } from './lib/util.js';

const PENANDA_KOSONG = new Set(['', '-', '--', 'n/a', 'na', 'null', 'undefined', 'tad']);

function keAngka(s) {
  if (!/^[\d.,\s]+$/.test(s) || !/\d/.test(s)) return null;
  const t = s.replace(/\s/g, '');
  if (t.includes('.') && t.includes(',')) {
    const desimal = t.lastIndexOf(',') > t.lastIndexOf('.') ? ',' : '.';
    const ribuan = desimal === ',' ? '.' : ',';
    return Number(t.split(ribuan).join('').replace(desimal, '.'));
  }
  const m = t.match(/^(\d+)([.,])(\d+)$/);
  if (m) {
    const [, depan, sep, belakang] = m;
    if (belakang.length === 3 && depan.length <= 3) return Number(depan + belakang);
    return Number(`${depan}.${belakang}`);
  }
  return /^\d+$/.test(t) ? Number(t) : null;
}

function bersihkan(s) {
  const teks = rapikan(s);
  if (PENANDA_KOSONG.has(teks.toLowerCase())) return { nilai: null, nilai_asli: teks };
  const angka = keAngka(teks);
  return angka !== null ? { nilai: angka, nilai_asli: teks } : { nilai: teks, nilai_asli: teks };
}

/** Cocokkan nama berkas (tanpa ekstensi, tanpa "(1)") ke judul di indeks. */
function cariSlug(namaBerkas, indeks) {
  const bersih = rapikan(namaBerkas.replace(/\.xlsx?$/i, '').replace(/\s*\(\d+\)\s*$/, ''));
  const kunci = (s) => rapikan(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const target = kunci(bersih);
  return indeks.find((r) => kunci(r.judul) === target);
}

/**
 * Parsing tabel. Mendukung dua bentuk yang ditemukan di situs:
 *  - PANJANG: kolom Kode|Variabel|Value|Satuan|Tahun, satu baris = satu nilai
 *  - LEBAR  : kolom Kode|Variabel|<nama-variabel-1>|<nama-variabel-2>|...,
 *             satu baris = satu kategori (mis. kabupaten/kota), tiap kolom
 *             variabel jadi satu nilai
 */
function parseTabel(html) {
  const $ = cheerio.load(html);
  const headerAsli = $('thead th').map((_, el) => rapikan($(el).text())).get();
  const rows = [];

  // Cari kolom lewat NAMA header, bukan posisi tetap — urutan kolom
  // ternyata beda antar dataset (kolom "#" di awal menggeser semua indeks).
  const idx = (nama) => headerAsli.findIndex((h) => h.toLowerCase() === nama);
  const iKode = idx('kode'), iVariabel = idx('variabel'), iValue = idx('value');
  const iSatuan = idx('satuan'), iTahun = idx('tahun');
  const bentukPanjang = iValue !== -1;

  $('tbody tr').each((_, tr) => {
    const sel = $(tr).find('th, td').map((_, td) => rapikan($(td).text())).get();
    if (!sel.length || sel.every((s) => s === '')) return;

    if (bentukPanjang) {
      rows.push({
        kode: iKode !== -1 ? (sel[iKode] || null) : null,
        variabel: iVariabel !== -1 ? (sel[iVariabel] || null) : null,
        ...bersihkan(sel[iValue] ?? ''),
        satuan: iSatuan !== -1 ? (sel[iSatuan] || null) : null,
        tahun: iTahun !== -1 && /^\d{4}$/.test(sel[iTahun]) ? Number(sel[iTahun]) : null,
      });
    } else {
      // Lebar: kolom "Variabel" = nama kategori baris (mis. kabupaten/kota).
      // Kolom-kolom ANTARA "Variabel" dan "Satuan"/"Tahun" = tiap sub-variabel.
      const kategori = iVariabel !== -1 ? sel[iVariabel] : sel[0];
      const batasAkhir = [iSatuan, iTahun].filter((i) => i !== -1).reduce((a, b) => Math.min(a, b), headerAsli.length);
      const mulai = iVariabel !== -1 ? iVariabel + 1 : 1;

      for (let i = mulai; i < batasAkhir; i++) {
        if (i === iKode) continue;
        rows.push({
          kategori,
          variabel: headerAsli[i],
          ...bersihkan(sel[i] ?? ''),
          tahun: iTahun !== -1 && /^\d{4}$/.test(sel[iTahun]) ? Number(sel[iTahun]) : null,
        });
      }
    }
  });

  return { headerAsli, bentuk: bentukPanjang ? 'panjang' : 'lebar', rows };
}

jalankan(async () => {
  const folder = process.argv[2];
  if (!folder || !fs.existsSync(folder)) {
    console.error('Pemakaian: node scripts/09-import-manual.js "<folder berisi .xls>"');
    process.exit(1);
  }

  const indeks = bacaCsv(CONFIG.FILE_INDEKS);
  const berkas = fs.readdirSync(folder).filter((f) => /\.xlsx?$/i.test(f));

  pastikanFolder(path.join(CONFIG.DIR_OUTPUT, 'rows'));

  const hasil = [];
  const takKetemu = [];
  const dilewati = [];

  for (const nama of berkas) {
    const cocok = cariSlug(nama, indeks);
    if (!cocok) { takKetemu.push(nama); continue; }

    const penuh = path.join(folder, nama);
    let buf;
    try {
      buf = fs.readFileSync(penuh);
    } catch (e) {
      dilewati.push(`${nama} (berkas terkunci/tidak bisa dibaca: ${e.code})`);
      continue;
    }
    // Berkas "Excel" situs ini sebenarnya HTML (lihat docs/01-temuan-api.md §6).
    if (!buf.subarray(0, 200).toString('utf8').toLowerCase().includes('<table')) {
      dilewati.push(`${nama} (bukan tabel HTML — mungkin XLSX asli, perlu penanganan beda)`);
      continue;
    }

    const { headerAsli, bentuk, rows } = parseTabel(buf.toString('utf8'));
    const isi = rows.filter((r) => r.nilai !== null && typeof r.nilai === 'number');

    // Kalau sudah ada rows/{slug}.json hasil crawl API, gabungkan (bukan menimpa).
    const tujuan = path.join(CONFIG.DIR_OUTPUT, 'rows', `${cocok.slug}.json`);
    let existing = [];
    if (fs.existsSync(tujuan)) {
      try { existing = JSON.parse(fs.readFileSync(tujuan, 'utf8')); } catch { existing = []; }
    }
    const gabung = [...existing, ...rows.map((r) => ({ ...r, _sumber: 'unduhan_manual' }))];
    fs.writeFileSync(tujuan, JSON.stringify(gabung, null, 2), 'utf8');

    hasil.push({
      berkas: nama, slug: cocok.slug, judul: cocok.judul, bentuk,
      header: headerAsli, total_baris: rows.length, baris_berisi_angka: isi.length,
      persen_isi: rows.length ? Math.round((isi.length / rows.length) * 100) : 0,
    });
  }

  console.log('='.repeat(70));
  console.log('IMPOR BERKAS MANUAL');
  console.log('='.repeat(70));
  console.log(`Folder        : ${folder}`);
  console.log(`Berkas .xls   : ${berkas.length}`);
  console.log(`Berhasil impor: ${hasil.length}`);
  console.log(`Tidak cocok   : ${takKetemu.length}`);
  console.log(`Dilewati      : ${dilewati.length}\n`);

  console.log('--- Ringkasan per dataset ---');
  for (const h of hasil.sort((a, b) => b.persen_isi - a.persen_isi)) {
    console.log(`  ${String(h.persen_isi).padStart(3)}% isi | ${h.baris_berisi_angka}/${h.total_baris} baris angka | [${h.bentuk}] ${h.judul}`);
  }

  if (takKetemu.length) {
    console.log('\n--- Tidak cocok dengan indeks (cek nama berkas) ---');
    for (const n of takKetemu) console.log(`  ? ${n}`);
  }
  if (dilewati.length) {
    console.log('\n--- Dilewati ---');
    for (const d of dilewati) console.log(`  - ${d}`);
  }

  fs.writeFileSync(
    path.join(CONFIG.DIR_OUTPUT, 'import-manual-ringkasan.json'),
    JSON.stringify({ hasil, takKetemu, dilewati }, null, 2), 'utf8'
  );
  console.log(`\nRincian lengkap -> output/import-manual-ringkasan.json`);
});
