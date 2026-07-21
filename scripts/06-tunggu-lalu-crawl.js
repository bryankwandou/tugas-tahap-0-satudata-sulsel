// ============================================================
// Penunggu otomatis.
//
// Memeriksa kesehatan situs berkala. Begitu situs pulih, crawl Tahap 3
// dijalankan sendiri. Kalau belum pulih, tidur lalu periksa lagi.
//
// Ini cara "melanjutkan dengan aman" saat situs sumber sedang lambat:
// kita tidak menembaki server yang kepayahan, tapi juga tidak perlu
// menunggui layar. Biaya ke server hanya 3 request ringan tiap siklus.
//
//   node scripts/06-tunggu-lalu-crawl.js
//   HALAMAN=24-36 JEDA_CEK_MENIT=20 node scripts/06-tunggu-lalu-crawl.js
//
// Berhenti sendiri kalau server menolak (403/429) — itu sinyal yang
// tidak boleh ditunggu-tunggu, harus dilaporkan ke pembimbing.
// ============================================================

import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from '../config.js';
import { cekSitus } from './00-cek-situs.js';
import { jeda } from './lib/http.js';
import { waktuSekarang } from './lib/util.js';

const JEDA_CEK_MENIT = Number(process.env.JEDA_CEK_MENIT) || 20;
const MAKS_JAM = Number(process.env.MAKS_JAM) || 12;

const DIR = path.dirname(fileURLToPath(import.meta.url));

function jalankanCrawl() {
  return new Promise((selesai) => {
    // LEWATI_CEK=1 karena kesehatan baru saja diperiksa di sini.
    const anak = spawn(process.execPath, [path.join(DIR, '02-detail.js')], {
      stdio: 'inherit',
      env: { ...process.env, LEWATI_CEK: '1' },
    });
    anak.on('exit', (kode) => selesai(kode));
  });
}

const batasWaktu = Date.now() + MAKS_JAM * 3600_000;
let siklus = 0;

while (Date.now() < batasWaktu) {
  siklus++;
  console.log(`\n===== Siklus ${siklus} — ${waktuSekarang()} =====`);

  const h = await cekSitus();

  if (h.status === 'ditolak') {
    console.error(`\n${h.pesan}`);
    console.error('Penunggu dihentikan. Jangan jalankan ulang sebelum lapor pembimbing.');
    process.exit(2);
  }

  const kali = (h.rata / CONFIG.BASELINE_MS).toFixed(1);
  console.log(`Rata-rata ${(h.rata / 1000).toFixed(2)} detik (${kali}x baseline) — ${h.status}`);

  if (h.status === 'sehat') {
    console.log('\nSitus pulih. Menjalankan crawl Tahap 3...\n');
    const kode = await jalankanCrawl();

    if (kode === 0) {
      console.log('\nCrawl selesai. Penunggu berhenti.');
      process.exit(0);
    }
    // Kode 2 = server menolak / kepayahan di tengah crawl.
    if (kode === 2) {
      console.error('\nCrawl dihentikan oleh pengaman. Penunggu ikut berhenti — lapor pembimbing.');
      process.exit(2);
    }
    console.warn(`\nCrawl berhenti dengan kode ${kode}. Menunggu lalu mencoba lagi ` +
                 `(sisa dataset akan dilanjutkan, bukan diulang).`);
  }

  const menit = JEDA_CEK_MENIT;
  console.log(`Belum saatnya. Periksa lagi ${menit} menit lagi.`);
  await jeda(menit * 60_000);
}

console.error(`\nSudah ${MAKS_JAM} jam menunggu dan situs tidak kunjung pulih. ` +
              `Penunggu berhenti — laporkan ke pembimbing.`);
process.exit(1);
