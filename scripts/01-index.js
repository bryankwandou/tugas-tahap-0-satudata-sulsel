// ============================================================
// TAHAP 2 — Kumpulkan Indeks
//   /dataset?page=1..47  -> data/datasets-index.csv  (harap 415 baris)
//   /organisasi          -> data/organizations.csv   (harap 57 baris)
// ============================================================

import fs from 'node:fs';
import * as cheerio from 'cheerio';
import { CONFIG } from '../config.js';
import { Sesi } from './lib/http.js';
import { pastikanFolder, rapikan, tulisCsv, jalankan } from './lib/util.js';

const sesi = new Sesi();

/** Ambil satu halaman daftar dataset. */
async function halamanDataset(page) {
  const { teks } = await sesi.get(`${CONFIG.BASE_URL}/dataset?page=${page}`);
  const $ = cheerio.load(teks);
  const hasil = [];

  $('a[href*="/dataset/detail/"]').each((_, el) => {
    const a = $(el);
    const slug = a.attr('href').split('/dataset/detail/')[1]?.split(/[?#]/)[0];
    if (!slug) return;

    // Judul = teks tautan tanpa isi badge (topik & jumlah dilihat).
    const salinan = a.clone();
    salinan.find('.badge').remove();

    const badge = a.find('.badge');
    hasil.push({
      slug,
      judul: rapikan(salinan.text()),
      url: `${CONFIG.BASE_URL}/dataset/detail/${slug}`,
      topik: rapikan(badge.eq(0).text()),
      // Badge kedua berikon `fa-eye` -> jumlah dilihat, bukan jumlah baris.
      jumlah_dilihat: rapikan(badge.eq(1).text()),
      // Nama SKPD ada di <span class="text-muted"> tepat setelah blok judul.
      skpd: rapikan(a.closest('.d-flex.align-items-center').next('span.text-muted').text()),
      halaman: page,
    });
  });

  const total = rapikan($('body').text()).match(/Showing\s+\d+\s+to\s+\d+\s+of\s+([\d.,]+)/i);
  return { hasil, totalTertulis: total ? Number(total[1].replace(/\D/g, '')) : null };
}

async function kumpulkanDataset() {
  const semua = new Map(); // slug -> baris (Map otomatis membuang duplikat)
  let totalTertulis = null;

  for (let page = 1; page <= CONFIG.HALAMAN_TERAKHIR; page++) {
    const { hasil, totalTertulis: t } = await halamanDataset(page);
    if (t) totalTertulis = t;
    for (const b of hasil) if (!semua.has(b.slug)) semua.set(b.slug, b);
    console.log(`[halaman ${page}/${CONFIG.HALAMAN_TERAKHIR}] +${hasil.length} — total unik ${semua.size}`);
    if (hasil.length === 0) {
      console.warn(`  ! halaman ${page} kosong — mungkin sudah melewati halaman terakhir`);
      break;
    }
  }
  return { baris: [...semua.values()], totalTertulis };
}

async function kumpulkanOrganisasi() {
  const { teks } = await sesi.get(`${CONFIG.BASE_URL}/organisasi`);
  fs.writeFileSync(`${CONFIG.DIR_CONTOH_RESPONSE}/organisasi-halaman.html`, teks, 'utf8');

  const $ = cheerio.load(teks);
  const semua = new Map(); // kunker -> baris

  // Tiap SKPD tampil sebagai tautan berfilter: /dataset?kunker=100421
  $('a[href*="kunker="]').each((_, el) => {
    const a = $(el);
    const kunker = new URL(a.attr('href'), CONFIG.BASE_URL).searchParams.get('kunker');
    if (!kunker) return;

    const salinan = a.clone();
    salinan.find('.badge, i, svg').remove();
    const nama = rapikan(salinan.text());

    if (nama && !semua.has(kunker)) {
      // jumlah_dataset tidak tersedia di halaman /organisasi;
      // diisi belakangan dengan menghitung dari indeks (tanpa request tambahan).
      semua.set(kunker, { kunker, nama, jumlah_dataset: 0, url: `${CONFIG.BASE_URL}/dataset?kunker=${kunker}` });
    }
  });

  return [...semua.values()];
}

jalankan(async () => {
  pastikanFolder(CONFIG.DIR_DATA, CONFIG.DIR_LOGS, CONFIG.DIR_CONTOH_RESPONSE);

  console.log('=== Mengumpulkan indeks dataset ===');
  const { baris, totalTertulis } = await kumpulkanDataset();
  tulisCsv(CONFIG.FILE_INDEKS, baris, [
    'slug', 'judul', 'url', 'topik', 'skpd', 'jumlah_dilihat', 'halaman',
  ]);

  console.log('\n=== Mengumpulkan daftar organisasi ===');
  const org = await kumpulkanOrganisasi();

  // Isi jumlah_dataset dengan mencocokkan nama SKPD dari indeks.
  const hitung = new Map();
  for (const b of baris) {
    const k = b.skpd.toUpperCase();
    hitung.set(k, (hitung.get(k) ?? 0) + 1);
  }
  for (const o of org) o.jumlah_dataset = hitung.get(o.nama.toUpperCase()) ?? 0;

  tulisCsv(CONFIG.FILE_ORGANISASI, org, ['kunker', 'nama', 'jumlah_dataset', 'url']);

  // --- Verifikasi (Tahap 2 langkah 4) ---
  const kosong = baris.filter((b) => !b.judul || !b.topik || !b.skpd).length;
  console.log('\n=== Verifikasi ===');
  console.log(`Dataset   : ${baris.length} (harapan ${CONFIG.TOTAL_DATASET_HARAPAN}, tertulis di situs: ${totalTertulis ?? '?'})`);
  console.log(`Organisasi: ${org.length} (harapan ${CONFIG.TOTAL_ORGANISASI_HARAPAN})`);
  console.log(`Baris dengan kolom kosong: ${kosong}`);
  console.log(`Total request: ${sesi.jumlahRequest}`);
  if (baris.length !== CONFIG.TOTAL_DATASET_HARAPAN) {
    console.warn('! Jumlah dataset tidak sama dengan harapan — catat penyebabnya di docs/.');
  }
});
