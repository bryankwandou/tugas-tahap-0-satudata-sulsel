// ============================================================
// TAHAP 3 — Ambil Detail dan Metadata
//
// Alur per dataset (semua sekuensial, jeda 2 detik di tiap request):
//   1. GET  /dataset/detail/{slug}      -> id internal + CSRF _token + info halaman
//   2. POST /dataset/data      (tahun kosong) -> daftar tahun yang tersedia
//   3. POST /dataset/data      per tahun      -> tabel isi data
//   4. POST /dataset/data/grafik (tahun terbaru) -> konfigurasi grafik (JSON)
//   5. POST /dataset/metadata                 -> tabel metadata
//
// PENTING: response disimpan MENTAH apa adanya ke raw/{slug}.json.
// Jangan pernah memparsing di sini — parsing dilakukan Tahap 5 secara
// lokal, supaya perbaikan logika tidak perlu membebani server lagi.
//
// Resumable: dataset yang file raw-nya sudah ada akan dilewati.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import * as cheerio from 'cheerio';
import { CONFIG } from '../config.js';
import { Sesi } from './lib/http.js';
import { bacaCsv, pastikanFolder, catatLog, waktuSekarang, jalankan, pilihRentang } from './lib/util.js';
import { cekSitus } from './00-cek-situs.js';

const sesi = new Sesi();

/**
 * Ambil id internal + CSRF token dari halaman detail.
 * Keduanya ditanam langsung di blok <script> halaman.
 */
function bacaKunci(html) {
  const token = html.match(/_token:\s*"([^"]+)"/)?.[1];
  // Beberapa halaman punya lebih dari satu `id:`; ambil yang dipakai fungsi data().
  const id = html.match(/url:\s*"[^"]*\/dataset\/data"[\s\S]{0,300}?id:\s*"(\d+)"/)?.[1]
          ?? html.match(/id:\s*"(\d+)"/)?.[1];
  return { token, id };
}

/** Daftar tahun diambil dari <select id="tahun"> di dalam partial hasil AJAX. */
function bacaTahun(htmlPartial) {
  const $ = cheerio.load(htmlPartial);
  return $('#tahun option')
    .map((_, el) => ($(el).attr('value') || '').trim())
    .get()
    .filter((v) => /^\d{4}$/.test(v));
}

async function ambilSatu(slug) {
  const tujuan = path.join(CONFIG.DIR_RAW, `${slug}.json`);
  if (fs.existsSync(tujuan)) {
    console.log(`[lewati] ${slug}`);
    return 'lewati';
  }

  // --- 1. Halaman detail ---
  const detail = await sesi.get(`${CONFIG.BASE_URL}/dataset/detail/${slug}`);
  if (detail.gagalKlien) throw new Error(`detail HTTP ${detail.status}`);

  const { token, id } = bacaKunci(detail.teks);
  if (!token || !id) throw new Error('token/id tidak ditemukan di halaman detail');

  const mentah = {
    slug,
    id,
    url: `${CONFIG.BASE_URL}/dataset/detail/${slug}`,
    diambil_pada: waktuSekarang(),
    halaman_detail_html: detail.teks,
    data_per_tahun: {},   // tahun -> HTML partial
    grafik: {},           // tahun -> array JSON
    metadata_html: null,
    tahun_tersedia: [],
  };

  // --- 2. Tabel data tanpa filter tahun (sekaligus sumber daftar tahun) ---
  const dataAwal = await sesi.post(`${CONFIG.BASE_URL}/dataset/data`, {
    _token: token, id, tahun: '', semester: '', triwulan: '', bulan: '',
  });
  mentah.data_per_tahun[''] = dataAwal.teks;

  const tahunList = bacaTahun(dataAwal.teks);
  mentah.tahun_tersedia = tahunList;

  // --- 3. Tabel data per tahun ---
  // Tanpa parameter tahun, kolom Value selalu "N/A" — isi sebenarnya hanya
  // muncul bila tahun diisi. Karena itu loop per tahun wajib.
  for (const tahun of tahunList) {
    const r = await sesi.post(`${CONFIG.BASE_URL}/dataset/data`, {
      _token: token, id, tahun, semester: '', triwulan: '', bulan: '',
    });
    mentah.data_per_tahun[tahun] = r.teks;
  }

  // --- 4. Konfigurasi grafik (tahun terbaru saja, agar hemat request) ---
  const tahunTerbaru = tahunList.at(-1);
  if (tahunTerbaru) {
    const g = await sesi.post(`${CONFIG.BASE_URL}/dataset/data/grafik`, {
      _token: token, id, tahun: tahunTerbaru,
    });
    try {
      mentah.grafik[tahunTerbaru] = JSON.parse(g.teks);
    } catch {
      mentah.grafik[tahunTerbaru] = { _gagal_parse: g.teks.slice(0, 2000) };
    }
  }

  // --- 5. Metadata ---
  const meta = await sesi.post(`${CONFIG.BASE_URL}/dataset/metadata`, { _token: token, id });
  mentah.metadata_html = meta.teks;

  pastikanFolder(CONFIG.DIR_RAW);
  fs.writeFileSync(tujuan, JSON.stringify(mentah, null, 2), 'utf8');
  console.log(`[ok] ${slug} — ${tahunList.length} tahun`);
  return 'ok';
}

jalankan(async () => {
  pastikanFolder(CONFIG.DIR_RAW, CONFIG.DIR_LOGS);

  // Periksa dulu situsnya sehat sebelum menambah beban berjam-jam.
  // Lewati dengan LEWATI_CEK=1 kalau memang sudah diperiksa manual.
  if (!process.env.LEWATI_CEK) {
    console.log('Memeriksa kesehatan situs sebelum mulai...');
    const h = await cekSitus();
    if (h.status === 'ditolak') { console.error(h.pesan); process.exit(2); }
    if (h.status !== 'sehat') {
      console.error(
        `\nSitus sedang ${h.status} (rata-rata ${(h.rata / 1000).toFixed(2)} detik). ` +
        `Crawl TIDAK dimulai.\nTunggu beberapa saat lalu periksa lagi dengan: ` +
        `node scripts/00-cek-situs.js`
      );
      process.exit(1);
    }
    console.log(`Situs sehat (rata-rata ${(h.rata / 1000).toFixed(2)} detik). Mulai.\n`);
  }

  const indeks = pilihRentang(bacaCsv(CONFIG.FILE_INDEKS));
  console.log(`${indeks.length} dataset akan diproses.\n`);

  const hitung = { ok: 0, lewati: 0, gagal: 0 };
  const mulai = Date.now();

  for (const [i, item] of indeks.entries()) {
    process.stdout.write(`(${i + 1}/${indeks.length}) `);
    try {
      hitung[await ambilSatu(item.slug)]++;
    } catch (e) {
      // Sinyal mundur diteruskan ke atas; hanya error biasa yang dicatat & dilewati.
      if (e.name === 'ServerMenolakError' || e.name === 'ServerKepayahanError') throw e;
      hitung.gagal++;
      console.error(`[GAGAL] ${item.slug}: ${e.message}`);
      catatLog(CONFIG.FILE_GAGAL, ['slug', 'error', 'waktu'], {
        slug: item.slug, error: e.message, waktu: waktuSekarang(),
      });
    }
  }

  const menit = ((Date.now() - mulai) / 60000).toFixed(1);
  const persen = ((hitung.ok + hitung.lewati) / indeks.length * 100).toFixed(1);
  console.log(`\n=== Selesai dalam ${menit} menit ===`);
  console.log(`ok=${hitung.ok} lewati=${hitung.lewati} gagal=${hitung.gagal} — keberhasilan ${persen}%`);
  console.log(`Total request: ${sesi.jumlahRequest}`);
  if (Number(persen) < 95) console.warn('! Di bawah target 95% — periksa logs/gagal.csv lalu jalankan ulang (resumable).');
});
