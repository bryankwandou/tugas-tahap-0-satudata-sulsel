// ============================================================
// Validasi silang: teks halaman yang disalin manual vs hasil crawl.
//
// Gunanya membuktikan indeks hasil crawl benar-benar sama dengan yang
// terlihat di layar — bukan sekadar percaya pada skrip sendiri.
//
//   node scripts/07-validasi.js <berkas-tempelan.txt>
//
// Berkas tempelan = hasil blok teks halaman /dataset yang di-copy dari
// browser, boleh beberapa halaman sekaligus.
//
// Sekalian memeriksa dugaan umum: "slug = judul yang disambung tanda
// hubung". Dugaan itu SALAH untuk banyak dataset, dan skrip ini
// menghitung persisnya berapa banyak.
// ============================================================

import fs from 'node:fs';
import { CONFIG } from '../config.js';
import { bacaCsv, rapikan, jalankan } from './lib/util.js';

const TOPIK = [
  'Belum ada Topik', 'Hukum dan Keamanan', 'Lingkungan Hidup', 'Infrastruktur',
  'Kependudukan', 'Pemerintahan', 'Pendidikan', 'Kemiskinan', 'Kesehatan',
  'Ekonomi', 'Sosial',
];

/** Ubah judul jadi slug ala "judul disambung tanda hubung". */
export function slugDariJudul(judul) {
  return rapikan(judul)
    .toLowerCase()
    .replace(/[()]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Untuk membandingkan judul: abaikan besar-kecil huruf dan tanda baca. */
const kunci = (s) => rapikan(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Ambil daftar judul dari teks halaman yang disalin. */
function bacaTempelan(teks) {
  const baris = teks.split('\n').map((b) => b.replace(/\s+$/, ''));
  const hasil = [];

  for (let i = 0; i < baris.length; i++) {
    const b = baris[i].trim();
    if (!b || b === 'List Dataset' || /^Showing \d+ to \d+/.test(b)) continue;
    if (/^\d+$/.test(b)) continue;              // angka jumlah dilihat
    if (b === b.toUpperCase() && /^[A-Z\s,\/().-]+$/.test(b)) continue; // nama SKPD

    // Baris judul diakhiri nama topik -> potong topiknya.
    const topik = TOPIK.find((t) => b.endsWith(' ' + t) || b === t);
    if (topik) {
      const judul = rapikan(b.slice(0, b.length - topik.length));
      if (judul) hasil.push({ judul, topik });
    }
  }
  return hasil;
}

jalankan(async () => {
  const berkas = process.argv[2];
  if (!berkas) { console.error('Pemakaian: node scripts/07-validasi.js <tempelan.txt>'); process.exit(1); }

  const tempelan = bacaTempelan(fs.readFileSync(berkas, 'utf8'));
  const indeks = bacaCsv(CONFIG.FILE_INDEKS);
  const petaIndeks = new Map(indeks.map((r) => [kunci(r.judul), r]));

  console.log(`Tempelan  : ${tempelan.length} judul`);
  console.log(`Indeks    : ${indeks.length} dataset\n`);

  const cocok = [], tidakKetemu = [], slugBeda = [];

  for (const t of tempelan) {
    const r = petaIndeks.get(kunci(t.judul));
    if (!r) { tidakKetemu.push(t); continue; }

    cocok.push({ ...t, slug: r.slug, url: r.url, halaman: r.halaman });
    const tebakan = slugDariJudul(t.judul);
    if (tebakan !== r.slug) slugBeda.push({ judul: t.judul, tebakan, asli: r.slug });
  }

  console.log('=== HASIL VALIDASI ===');
  console.log(`Cocok dengan indeks : ${cocok.length}/${tempelan.length}`);
  console.log(`Tidak ketemu        : ${tidakKetemu.length}`);
  for (const t of tidakKetemu) console.log(`  ! "${t.judul}"`);

  console.log(`\n=== UJI DUGAAN "slug = judul disambung tanda hubung" ===`);
  const persen = (slugBeda.length / cocok.length * 100).toFixed(1);
  console.log(`Slug tebakan MELESET: ${slugBeda.length}/${cocok.length} (${persen}%)`);
  console.log('Kalau slug dibuat dari judul, sebanyak itu link akan salah/404.\n');
  console.log('Contoh perbedaan:');
  for (const s of slugBeda.slice(0, 12)) {
    console.log(`  judul   : ${s.judul}`);
    console.log(`  tebakan : ${s.tebakan}`);
    console.log(`  ASLI    : ${s.asli}\n`);
  }

  // Simpan hasil cocok untuk dipakai ekspor Excel.
  fs.writeFileSync('output/validasi-tempelan.json',
    JSON.stringify({ cocok, tidakKetemu, slugBeda }, null, 2), 'utf8');
  console.log(`Rincian lengkap -> output/validasi-tempelan.json`);
});
