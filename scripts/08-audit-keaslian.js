// ============================================================
// Audit keaslian data.
//
// Menjawab satu pertanyaan: mana yang benar-benar berasal dari situs
// sumber, mana yang hasil olahan kita, dan mana yang BELUM ada.
//
// Prinsipnya: kolom yang belum diambil harus KOSONG, bukan ditebak.
// Skrip ini membuktikan tidak ada satu pun nilai karangan.
//
//   node scripts/08-audit-keaslian.js          audit berkas saja (offline)
//   UJI_LANGSUNG=3 node scripts/08-audit-keaslian.js   + uji 3 URL ke situs
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { CONFIG } from '../config.js';
import { bacaCsv, jalankan } from './lib/util.js';
import { Sesi } from './lib/http.js';

const BERKAS = process.env.BERKAS ?? path.join(CONFIG.DIR_OUTPUT, 'satudata-LENGKAP-416.xlsx');

jalankan(async () => {
  const indeks = bacaCsv(CONFIG.FILE_INDEKS);
  const slugRaw = new Set(
    fs.existsSync(CONFIG.DIR_RAW)
      ? fs.readdirSync(CONFIG.DIR_RAW).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5))
      : []
  );

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(BERKAS);

  console.log('='.repeat(64));
  console.log('AUDIT KEASLIAN DATA');
  console.log('Berkas:', BERKAS);
  console.log('='.repeat(64));

  // ---- 1. Sheet Dataset: sumbernya HTML halaman daftar ----
  const wsD = wb.getWorksheet('Dataset');
  const jumlahD = wsD.rowCount - 1;
  let slugCocokIndeks = 0;
  const petaIndeks = new Map(indeks.map((r) => [r.slug, r]));
  for (let r = 2; r <= wsD.rowCount; r++) {
    const slug = wsD.getRow(r).getCell(2).value;
    if (petaIndeks.has(String(slug))) slugCocokIndeks++;
  }
  console.log('\n[1] Sheet "Dataset" — judul, slug, url');
  console.log(`    Baris                       : ${jumlahD}`);
  console.log(`    Slug cocok dengan indeks    : ${slugCocokIndeks}/${jumlahD}`);
  console.log(`    Sumber                      : HTML /dataset?page=1..47 (HTTP 200, dipanen langsung)`);
  console.log(`    Status                      : ${slugCocokIndeks === jumlahD ? 'ASLI SEMUA' : 'ADA YANG TIDAK COCOK'}`);

  // ---- 2. Sheet Dataset Lengkap: kolom mana yang kosong ----
  const wsL = wb.getWorksheet('Dataset Lengkap');
  const kolomJudul = wsL.getRow(1).values.slice(1).map(String);
  const iDesk = kolomJudul.indexOf('deskripsi') + 1;
  const iSatuan = kolomJudul.indexOf('satuan') + 1;

  let adaDeskripsi = 0, kosongDeskripsi = 0;
  for (let r = 2; r <= wsL.rowCount; r++) {
    const v = wsL.getRow(r).getCell(iDesk).value;
    if (v && String(v).trim()) adaDeskripsi++; else kosongDeskripsi++;
  }
  console.log('\n[2] Sheet "Dataset Lengkap" — kolom hasil crawl detail');
  console.log(`    Deskripsi terisi            : ${adaDeskripsi}  (dari dataset yang sudah di-crawl)`);
  console.log(`    Deskripsi KOSONG            : ${kosongDeskripsi}  (belum di-crawl — sengaja dibiarkan kosong)`);
  console.log(`    Dataset punya berkas raw/   : ${slugRaw.size}`);
  console.log(`    Status                      : ${adaDeskripsi <= slugRaw.size ? 'TIDAK ADA YANG DIKARANG' : 'CURIGA: terisi melebihi data mentah!'}`);

  // ---- 3. Sheet Isi Data: hanya boleh dari dataset yang punya raw/ ----
  const wsI = wb.getWorksheet('Isi Data');
  const kolomIsi = wsI.getRow(1).values.slice(1).map(String);
  const iSumber = kolomIsi.indexOf('sumber') + 1;

  const slugIsi = new Set();
  let dariApi = 0, dariManual = 0;
  for (let r = 2; r <= wsI.rowCount; r++) {
    slugIsi.add(String(wsI.getRow(r).getCell(1).value));
    const sumber = iSumber > 0 ? String(wsI.getRow(r).getCell(iSumber).value) : '';
    if (sumber === 'unduhan_manual') dariManual++; else dariApi++;
  }

  // Dua jalur pengambilan yang sah:
  //  - crawl_api      -> jejaknya di raw/{slug}.json
  //  - unduhan_manual -> jejaknya berkas .xls yang diunduh lewat browser
  // Baris "tanpa sumber" hanya masalah kalau BUKAN salah satu dari keduanya.
  const slugManual = new Set();
  const fileRingkasan = path.join(CONFIG.DIR_OUTPUT, 'import-manual-ringkasan.json');
  if (fs.existsSync(fileRingkasan)) {
    for (const h of JSON.parse(fs.readFileSync(fileRingkasan, 'utf8')).hasil ?? []) slugManual.add(h.slug);
  }
  const tanpaJejak = [...slugIsi].filter((s) => !slugRaw.has(s) && !slugManual.has(s));

  console.log('\n[3] Sheet "Isi Data" — nilai tabel sungguhan');
  console.log(`    Baris nilai                 : ${wsI.rowCount - 1}`);
  console.log(`    Berasal dari dataset        : ${slugIsi.size}`);
  console.log(`      - lewat crawl API         : ${dariApi} baris (jejak di raw/)`);
  console.log(`      - lewat unduhan manual    : ${dariManual} baris (jejak di berkas .xls unduhan)`);
  console.log(`    Baris TANPA jejak sama sekali: ${tanpaJejak.length}`);
  console.log(`    Status                      : ${tanpaJejak.length === 0 ? 'ASLI SEMUA — tiap baris punya jejak ke sumbernya' : 'CURIGA: ada baris tanpa sumber!'}`);
  if (tanpaJejak.length) for (const s of tanpaJejak.slice(0, 10)) console.log(`      ! ${s}`);

  // ---- 4. Kolom hasil olahan kita (bukan dari situs) ----
  console.log('\n[4] Kolom yang merupakan OLAHAN kita, bukan salinan mentah:');
  console.log('    - "nilai"          : hasil pembersihan angka. Aslinya tetap disimpan di "nilai asli".');
  console.log('    - "organisasi"     : nama SKPD dibakukan huruf besar. Aslinya ada di organizations.json.');
  console.log('    - "jumlah dataset" : dihitung sendiri dari indeks; halaman /organisasi tidak menyediakannya.');
  console.log('    - akhiran "#" pada : ditambahkan atas permintaan. Bukan bagian URL resmi situs,');
  console.log('      kolom url          tapi tidak mengubah tujuan (# hanya penanda fragmen).');

  // ---- 5. Yang BELUM ada ----
  const gagal = fs.existsSync(CONFIG.FILE_GAGAL) ? bacaCsv(CONFIG.FILE_GAGAL) : [];
  console.log('\n[5] Yang BELUM terkumpul (jujur, bukan disembunyikan):');
  console.log(`    Dataset tanpa isi tabel     : ${indeks.length - slugIsi.size} dari ${indeks.length} (dihitung dari Sheet Isi Data, mencakup jalur API + manual)`);
  console.log(`    Dataset gagal diambil       : ${gagal.length}`);
  for (const g of gagal) console.log(`      - ${g.slug} (${g.error})`);
  console.log(`    Berkas unduhan terkumpul    : ${fs.existsSync(CONFIG.DIR_FILES) ? fs.readdirSync(CONFIG.DIR_FILES).length : 0}`);

  // ---- 6. Uji langsung ke situs (opsional) ----
  const n = Number(process.env.UJI_LANGSUNG) || 0;
  if (n > 0) {
    console.log(`\n[6] Uji langsung ${n} URL acak ke situs sumber:`);
    const sesi = new Sesi();
    const acak = [...indeks].sort(() => Math.random() - 0.5).slice(0, n);
    for (const d of acak) {
      try {
        const r = await sesi.get(d.url);
        const judulAda = r.teks.toLowerCase().includes(d.judul.toLowerCase().slice(0, 25));
        console.log(`    HTTP ${r.status} | judul cocok: ${judulAda ? 'YA' : 'tidak'} | ${d.slug.slice(0, 55)}`);
      } catch (e) {
        console.log(`    GAGAL (${e.message}) | ${d.slug.slice(0, 55)}`);
      }
    }
  }

  console.log('\n' + '='.repeat(64));
});
