// ============================================================
// TAHAP 4 — Unduh Berkas
//
// Endpoint: GET /dataset/unduh_excel/{slug}?tahun=&semester=&triwulan=&bulan=&tipe=excel
//
// DUA TEMUAN PENTING yang memengaruhi tahap ini:
//
// 1. Berkas "Excel" dari situs ini SEBENARNYA HTML <table> yang diberi
//    nama .xls (Content-Type: text/html). Excel/LibreOffice tetap bisa
//    membukanya, tapi ini bukan XLSX asli. Kita simpan apa adanya dengan
//    ekstensi .xls agar jujur, dan mencatatnya di laporan anomali.
//
// 2. Tanpa parameter `tahun`, kolom Value berisi "N/A" — berkasnya kosong
//    isi. Karena itu kita mengunduh TAHUN TERBARU YANG BERISI DATA,
//    dibaca dari raw/{slug}.json hasil Tahap 3 (tanpa request tambahan).
//
// Resumable: berkas yang sudah ada dilewati.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import { CONFIG } from '../config.js';
import { Sesi } from './lib/http.js';
import { bacaCsv, pastikanFolder, catatLog, waktuSekarang, jalankan, pilihRentang } from './lib/util.js';

const sesi = new Sesi();

/** Tahun terbaru yang benar-benar punya nilai (bukan semua N/A). */
function tahunBerisi(slug) {
  const f = path.join(CONFIG.DIR_RAW, `${slug}.json`);
  if (!fs.existsSync(f)) return null;
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));

  for (const tahun of [...(d.tahun_tersedia ?? [])].reverse()) {
    const html = d.data_per_tahun?.[tahun] ?? '';
    const nilai = [...html.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)]
      .map((m) => m[1].replace(/<[^>]*>/g, '').trim());
    if (nilai.some((v) => /^[\d.,]+$/.test(v) && v !== '0')) return tahun;
  }
  return d.tahun_tersedia?.at(-1) ?? '';
}

/** Berkas valid = bukan halaman error, dan benar berisi tabel. */
function periksaBerkas(buffer) {
  const awal = buffer.subarray(0, 4);
  if (awal[0] === 0x50 && awal[1] === 0x4b) return 'xlsx_asli';          // PK.. = zip/xlsx
  if (awal[0] === 0xd0 && awal[1] === 0xcf) return 'xls_biner';          // OLE2 = xls lama
  const teks = buffer.subarray(0, 2000).toString('utf8').toLowerCase();
  if (teks.includes('<table')) return 'html_tabel';                      // kasus situs ini
  if (teks.includes('<!doctype html') || teks.includes('<html')) return 'HALAMAN_HTML_BUKAN_DATA';
  return 'TIDAK_DIKENALI';
}

const STATUS_VALID = ['xlsx_asli', 'xls_biner', 'html_tabel'];

async function unduhSatu(slug) {
  const tujuan = path.join(CONFIG.DIR_FILES, `${slug}.xls`);
  if (fs.existsSync(tujuan) && fs.statSync(tujuan).size > 0) {
    console.log(`[lewati] ${slug}`);
    return { status: 'lewati' };
  }

  const tahun = tahunBerisi(slug) ?? '';
  const url = `${CONFIG.BASE_URL}/dataset/unduh_excel/${slug}`
            + `?tahun=${tahun}&semester=&triwulan=&bulan=&tipe=excel`;

  const r = await sesi.get(url);
  if (r.gagalKlien) throw new Error(`HTTP ${r.status}`);

  const jenis = periksaBerkas(r.buffer);
  if (r.buffer.length === 0) throw new Error('berkas 0 byte');
  if (!STATUS_VALID.includes(jenis)) throw new Error(`isi tidak valid: ${jenis}`);

  pastikanFolder(CONFIG.DIR_FILES);
  fs.writeFileSync(tujuan, r.buffer);
  console.log(`[ok] ${slug} — ${r.buffer.length} byte, ${jenis}, tahun ${tahun || '(semua)'}`);
  return { status: 'ok', ukuran: r.buffer.length, jenis, tahun };
}

jalankan(async () => {
  pastikanFolder(CONFIG.DIR_FILES, CONFIG.DIR_LOGS);
  const indeks = pilihRentang(bacaCsv(CONFIG.FILE_INDEKS));

  const hitung = { ok: 0, lewati: 0, gagal: 0 };
  let totalByte = 0;

  for (const [i, item] of indeks.entries()) {
    process.stdout.write(`(${i + 1}/${indeks.length}) `);
    try {
      const h = await unduhSatu(item.slug);
      hitung[h.status]++;
      totalByte += h.ukuran ?? 0;
      if (h.status === 'ok') {
        catatLog(CONFIG.FILE_UNDUHAN, ['slug', 'nama_berkas', 'ukuran_byte', 'jenis', 'tahun', 'status', 'waktu'], {
          slug: item.slug, nama_berkas: `${item.slug}.xls`, ukuran_byte: h.ukuran,
          jenis: h.jenis, tahun: h.tahun, status: 'ok', waktu: waktuSekarang(),
        });
      }
    } catch (e) {
      if (e.name === 'ServerMenolakError' || e.name === 'ServerKepayahanError') throw e;
      hitung.gagal++;
      console.error(`[GAGAL] ${item.slug}: ${e.message}`);
      catatLog(CONFIG.FILE_UNDUHAN, ['slug', 'nama_berkas', 'ukuran_byte', 'jenis', 'tahun', 'status', 'waktu'], {
        slug: item.slug, nama_berkas: '', ukuran_byte: 0, jenis: '', tahun: '',
        status: `gagal: ${e.message}`, waktu: waktuSekarang(),
      });
    }
  }

  console.log(`\n=== Selesai ===`);
  console.log(`ok=${hitung.ok} lewati=${hitung.lewati} gagal=${hitung.gagal}`);
  console.log(`Ukuran total folder ${CONFIG.DIR_FILES}/: ${(totalByte / 1024 / 1024).toFixed(2)} MB`);
});
