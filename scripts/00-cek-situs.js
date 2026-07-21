// ============================================================
// Pemeriksa kesehatan situs sumber.
//
// Jalankan SEBELUM crawl berat. Mengambil satu halaman ringan beberapa kali
// dan melaporkan waktu responsnya.
//
//   node scripts/00-cek-situs.js
//
// Kode keluar:
//   0 = sehat, boleh crawl
//   1 = melambat, sebaiknya tunggu
//   2 = server menolak (403/429) — jangan crawl, lapor pembimbing
//
// Dipakai juga oleh 02-detail.js sebagai pemeriksaan awal otomatis.
// ============================================================

import { pathToFileURL } from 'node:url';
import { CONFIG } from '../config.js';
import { Sesi, jeda } from './lib/http.js';

const JUMLAH_UJI = 3;

/** @returns {Promise<{status:string, rata:number, waktu:number[]}>} */
export async function cekSitus({ diam = false } = {}) {
  const sesi = new Sesi();
  const waktu = [];

  for (let i = 0; i < JUMLAH_UJI; i++) {
    const mulai = Date.now();
    try {
      await sesi.get(`${CONFIG.BASE_URL}/dataset?page=1`);
      const d = Date.now() - mulai;
      waktu.push(d);
      if (!diam) console.log(`  uji ${i + 1}/${JUMLAH_UJI}: ${(d / 1000).toFixed(2)} detik`);
    } catch (e) {
      if (e.name === 'ServerMenolakError') return { status: 'ditolak', rata: 0, waktu, pesan: e.message };
      waktu.push(CONFIG.TIMEOUT_MS);
      if (!diam) console.log(`  uji ${i + 1}/${JUMLAH_UJI}: GAGAL — ${e.message}`);
    }
    if (i < JUMLAH_UJI - 1) await jeda(CONFIG.JEDA_MS);
  }

  const rata = waktu.reduce((a, b) => a + b, 0) / waktu.length;
  const status = rata > CONFIG.AMBANG_BAHAYA_MS ? 'bahaya'
               : rata > CONFIG.AMBANG_LAMBAT_MS ? 'lambat'
               : 'sehat';
  return { status, rata, waktu };
}

// Dijalankan langsung dari terminal (bukan di-import).
// pathToFileURL dipakai supaya cocok juga bila path proyek mengandung spasi —
// import.meta.url meng-encode spasi jadi %20, perbandingan string biasa gagal.
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(`Memeriksa ${CONFIG.BASE_URL} ...`);
  const h = await cekSitus();

  if (h.status === 'ditolak') {
    console.error(`\n${h.pesan}`);
    process.exit(2);
  }

  const kali = (h.rata / CONFIG.BASELINE_MS).toFixed(1);
  console.log(`\nRata-rata: ${(h.rata / 1000).toFixed(2)} detik — status: ${h.status.toUpperCase()}`);
  console.log(`Baseline situs segar: ${(CONFIG.BASELINE_MS / 1000).toFixed(2)} detik ` +
              `-> sekarang ${kali}x lebih lambat.`);
  console.log(`Acuan: sehat < ${CONFIG.AMBANG_LAMBAT_MS / 1000}s, ` +
              `bahaya > ${CONFIG.AMBANG_BAHAYA_MS / 1000}s`);

  if (h.status === 'sehat') {
    console.log('\nSitus sehat. Crawl boleh dijalankan.');
    process.exit(0);
  }
  console.warn(`\nSitus ${h.status}. Sebaiknya tunggu dan periksa lagi nanti.`);
  process.exit(1);
}
