// Utilitas kecil yang dipakai lintas tahap: CSV, folder, teks, logging.

import fs from 'node:fs';
import path from 'node:path';

export const pastikanFolder = (...dirs) => {
  for (const d of dirs) fs.mkdirSync(d, { recursive: true });
};

/** Rapikan teks HTML: hapus &nbsp;, spasi ganda, spasi tepi. */
export const rapikan = (s) =>
  (s ?? '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();

// ---------- CSV ----------

const kutip = (v) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function tulisCsv(file, baris, kolom) {
  pastikanFolder(path.dirname(file));
  const isi = [kolom.join(','), ...baris.map((b) => kolom.map((k) => kutip(b[k])).join(','))];
  fs.writeFileSync(file, isi.join('\n') + '\n', 'utf8');
}

/** Parser CSV kecil yang sadar tanda kutip (cukup untuk file buatan kita sendiri). */
export function bacaCsv(file) {
  const teks = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n').replace(/\n$/, '');
  const baris = [];
  let sel = [], buf = '', dalamKutip = false;

  for (let i = 0; i < teks.length; i++) {
    const c = teks[i];
    if (dalamKutip) {
      if (c === '"') {
        if (teks[i + 1] === '"') { buf += '"'; i++; } else dalamKutip = false;
      } else buf += c;
    } else if (c === '"') dalamKutip = true;
    else if (c === ',') { sel.push(buf); buf = ''; }
    else if (c === '\n') { sel.push(buf); baris.push(sel); sel = []; buf = ''; }
    else buf += c;
  }
  sel.push(buf); baris.push(sel);

  const kolom = baris.shift();
  return baris
    .filter((b) => b.length === kolom.length)
    .map((b) => Object.fromEntries(kolom.map((k, i) => [k, b[i]])));
}

/** Tambah satu baris ke file log CSV, buat header bila file belum ada. */
export function catatLog(file, kolom, data) {
  pastikanFolder(path.dirname(file));
  if (!fs.existsSync(file)) fs.writeFileSync(file, kolom.join(',') + '\n', 'utf8');
  fs.appendFileSync(file, kolom.map((k) => kutip(data[k])).join(',') + '\n', 'utf8');
}

/**
 * Pilih sebagian indeks lewat variabel lingkungan — supaya bisa mengerjakan
 * per bagian tanpa mengubah kode:
 *
 *   BATAS=3                  3 dataset pertama (uji coba)
 *   MULAI=208 SAMPAI=324     baris ke-208 s/d 324
 *   HALAMAN=24-36            semua dataset di halaman 24 sampai 36
 *
 * Nomor baris dan halaman dihitung mulai dari 1, batas atas ikut diproses.
 */
export function pilihRentang(baris) {
  const { HALAMAN, MULAI, SAMPAI, BATAS } = process.env;

  if (HALAMAN) {
    const [a, b = a] = HALAMAN.split('-').map(Number);
    const dipilih = baris.filter((r) => +r.halaman >= a && +r.halaman <= b);
    console.log(`Rentang: halaman ${a}-${b} -> ${dipilih.length} dataset`);
    return dipilih;
  }

  const mulai = MULAI ? Number(MULAI) - 1 : 0;
  const sampai = SAMPAI ? Number(SAMPAI) : (BATAS ? mulai + Number(BATAS) : baris.length);
  const dipilih = baris.slice(mulai, sampai);
  console.log(`Rentang: baris ${mulai + 1}-${Math.min(sampai, baris.length)} -> ${dipilih.length} dataset`);
  return dipilih;
}

export const waktuSekarang = () =>
  new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Makassar' }).slice(0, 16);

/**
 * Bungkus main() supaya ServerMenolakError selalu menghentikan proses
 * dengan pesan jelas, bukan stack trace yang membingungkan.
 */
export async function jalankan(main) {
  try {
    await main();
  } catch (e) {
    if (e.name === 'ServerMenolakError' || e.name === 'ServerKepayahanError') {
      console.error('\n' + '='.repeat(70));
      console.error(e.message);
      console.error('='.repeat(70));
      process.exit(2);
    }
    throw e;
  }
}
