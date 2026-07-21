// ============================================================
// TAHAP 5 — Normalisasi dan Laporan Anomali
//
// Hanya membaca raw/ dan data/ dari disk. TIDAK ADA REQUEST KE SERVER.
// Boleh dijalankan ulang sesering mungkin — inilah gunanya menyimpan mentah.
//
// Keluaran:
//   output/organizations.json
//   output/datasets.json
//   output/resources.json
//   output/rows/{slug}.json
//   docs/05-laporan-anomali.md   (angka & contoh dihitung otomatis)
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import * as cheerio from 'cheerio';
import { CONFIG } from '../config.js';
import { bacaCsv, pastikanFolder, rapikan, jalankan } from './lib/util.js';

// ------------------------------------------------------------
// Pencatat anomali: kumpulkan contoh konkret, bukan cuma hitungan.
// ------------------------------------------------------------
const anomali = new Map();
function catat(jenis, contoh) {
  if (!anomali.has(jenis)) anomali.set(jenis, { jumlah: 0, contoh: [] });
  const a = anomali.get(jenis);
  a.jumlah++;
  // Contoh dibuat unik supaya laporan tidak dipenuhi baris kembar.
  if (a.contoh.length < 8 && !a.contoh.includes(contoh)) a.contoh.push(contoh);
}

// ------------------------------------------------------------
// Pembersih nilai
// ------------------------------------------------------------

/** Nilai kosong ditulis bermacam-macam di sumber. Semua -> null. */
const PENANDA_KOSONG = new Set(['', '-', '--', 'n/a', 'na', 'null', 'nil', 'tidak ada', 'tad', '.']);

function bersihkanNilai(mentah, konteks) {
  const s = rapikan(mentah);
  if (PENANDA_KOSONG.has(s.toLowerCase())) {
    if (s !== '') catat(`nilai-kosong-ditulis-"${s}"`, konteks);
    return { nilai: null, nilai_asli: s };
  }

  const angka = keAngka(s);
  if (angka !== null) return { nilai: angka, nilai_asli: s };

  return { nilai: s, nilai_asli: s };
}

/**
 * Format angka di sumber campur aduk: "1.234", "1,234", "1234", "12,5".
 * Aturan yang dipakai (dan alasannya) didokumentasikan di laporan anomali.
 */
function keAngka(s) {
  if (!/^[\d.,\s]+$/.test(s) || !/\d/.test(s)) return null;
  const t = s.replace(/\s/g, '');

  // Dua-duanya ada: yang terakhir muncul adalah pemisah desimal.
  if (t.includes('.') && t.includes(',')) {
    const desimal = t.lastIndexOf(',') > t.lastIndexOf('.') ? ',' : '.';
    const ribuan = desimal === ',' ? '.' : ',';
    catat('angka-format-campuran-titik-dan-koma', s);
    return Number(t.split(ribuan).join('').replace(desimal, '.'));
  }

  // Satu jenis pemisah saja. Kelompok 3 digit -> pemisah ribuan (gaya Indonesia).
  const m = t.match(/^(\d+)([.,])(\d+)$/);
  if (m) {
    const [, depan, sep, belakang] = m;
    if (belakang.length === 3 && depan.length <= 3) {
      catat(`angka-ambigu-"${s}"-ditafsirkan-ribuan`, s);
      return Number(depan + belakang);
    }
    return Number(`${depan}.${belakang}`);
  }

  if (/^\d+([.,]\d{3})+$/.test(t)) return Number(t.replace(/[.,]/g, ''));
  return /^\d+$/.test(t) ? Number(t) : null;
}

/** Samakan penulisan nama SKPD: huruf besar semua, spasi & tanda baca rapi. */
function kanonSkpd(nama) {
  return rapikan(nama)
    .toUpperCase()
    .replace(/\.$/, '')
    .replace(/\s*([\/,])\s*/g, '$1')
    .replace(/\bPROV\b\.?\s*SULSEL/g, 'PROVINSI SULAWESI SELATAN')
    .replace(/\bPROVINSI SULAWESI SELATAN\b/g, 'PROVINSI SULAWESI SELATAN')
    .trim();
}

/** Samakan header kolom antar dataset. */
function kanonHeader(h) {
  const s = rapikan(h).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  return { '': 'no', '#': 'no', no: 'no', kode: 'kode', variabel: 'variabel',
           value: 'nilai', nilai: 'nilai', satuan: 'satuan', tahun: 'tahun' }[s] ?? s;
}

/** Tahun yang terselip di judul dataset, mis. "... Tahun 2023". */
function tahunDariJudul(judul) {
  const m = judul.match(/\b(19|20)\d{2}\b/);
  return m ? m[0] : null;
}

// ------------------------------------------------------------
// Parser partial HTML hasil Tahap 3
// ------------------------------------------------------------

function parseTabelData(html, slug, tahun) {
  const $ = cheerio.load(html);
  const tabel = $('table').first();
  if (!tabel.length) return { header: [], baris: [] };

  const headerAsli = tabel.find('thead th').map((_, el) => rapikan($(el).text())).get();
  const header = headerAsli.map(kanonHeader);

  // Dua bentuk tabel ditemukan di situs (lihat scripts/09-import-manual.js):
  //  - PANJANG: kolom Value tunggal, satu baris = satu nilai.
  //  - LEBAR  : kolom "Variabel" jadi nama kategori (mis. Laki-Laki/Perempuan
  //             sebagai kolom terpisah), satu baris = banyak nilai sekaligus.
  // Sebelumnya kode ini hanya menangani bentuk panjang — bentuk lebar
  // selalu menghasilkan nol baris berisi angka (semua kolom non-Value
  // ikut dianggap "nilai" tunggal padahal ada beberapa kolom nilai).
  const iVariabel = header.indexOf('variabel');
  const iSatuan = header.indexOf('satuan');
  const iTahunKol = header.indexOf('tahun');
  const bentukPanjang = header.includes('nilai');

  const baris = [];
  tabel.find('tbody tr').each((_, tr) => {
    const sel = $(tr).find('th, td').map((_, td) => rapikan($(td).text())).get();
    if (!sel.length || sel.every((s) => s === '')) return;

    if (bentukPanjang) {
      const obj = {};
      header.forEach((k, i) => {
        if (k === 'no') return;
        const { nilai, nilai_asli } = bersihkanNilai(sel[i] ?? '', `${slug} (kolom ${k})`);
        obj[k] = nilai;
        if (k === 'nilai') obj.nilai_asli = nilai_asli;
      });
      if (!obj.tahun && tahun) obj.tahun = Number(tahun);
      baris.push(obj);
    } else {
      const kategori = iVariabel !== -1 ? sel[iVariabel] : sel[0];
      const batasAkhir = [iSatuan, iTahunKol].filter((i) => i !== -1).reduce((a, b) => Math.min(a, b), header.length);
      const mulai = iVariabel !== -1 ? iVariabel + 1 : 1;
      for (let i = mulai; i < batasAkhir; i++) {
        const { nilai, nilai_asli } = bersihkanNilai(sel[i] ?? '', `${slug} (kolom ${headerAsli[i]})`);
        baris.push({
          kategori, variabel: headerAsli[i], nilai, nilai_asli,
          satuan: iSatuan !== -1 ? sel[iSatuan] : null,
          tahun: iTahunKol !== -1 && /^\d{4}$/.test(sel[iTahunKol]) ? Number(sel[iTahunKol]) : (tahun ? Number(tahun) : null),
        });
      }
    }
  });

  return { header, headerAsli, baris };
}

function parseMetadata(html) {
  const $ = cheerio.load(html);
  const meta = {};
  $('tr').each((_, tr) => {
    const sel = $(tr).find('td');
    if (sel.length < 2) return;
    const kunci = rapikan($(sel[0]).text());
    const nilai = rapikan($(sel[1]).text()).replace(/^Tanggal\s+/, '');
    if (kunci) meta[kanonHeader(kunci)] = PENANDA_KOSONG.has(nilai.toLowerCase()) ? null : nilai;
  });
  return meta;
}

function parseDeskripsi(html) {
  const $ = cheerio.load(html);
  const idx = $('*').filter((_, el) => rapikan($(el).text()) === 'Deskripsi Dataset').first();
  return rapikan(idx.parent().find('p, span').first().text()) || null;
}

// ------------------------------------------------------------
// Program utama
// ------------------------------------------------------------

jalankan(async () => {
  pastikanFolder(CONFIG.DIR_OUTPUT, path.join(CONFIG.DIR_OUTPUT, 'rows'), 'docs');

  const indeks = bacaCsv(CONFIG.FILE_INDEKS);
  const orgCsv = bacaCsv(CONFIG.FILE_ORGANISASI);

  // ---- organizations.json ----
  // Gabungkan SKPD yang bernama sama setelah dikanonkan.
  const orgPerKanon = new Map();
  for (const o of orgCsv) {
    const kanon = kanonSkpd(o.nama);
    if (!orgPerKanon.has(kanon)) {
      orgPerKanon.set(kanon, { id: o.kunker, kunker: o.kunker, nama: kanon, nama_asli: [], jumlah_dataset: 0 });
    }
    const t = orgPerKanon.get(kanon);
    if (!t.nama_asli.includes(o.nama)) t.nama_asli.push(o.nama);
    if (t.nama_asli.length > 1) catat('skpd-nama-berbeda-untuk-instansi-sama', `${kanon}: ${t.nama_asli.join(' | ')}`);
    if (!/[A-Z]{3,}/.test(kanon) || kanon.length < 6) catat('skpd-nama-mencurigakan-bukan-instansi', `${o.kunker} = "${o.nama}"`);
  }

  // Nama SKPD di indeks yang tidak ada di daftar /organisasi.
  const kanonKeOrg = new Map([...orgPerKanon].map(([k, v]) => [k, v]));
  for (const d of indeks) {
    const k = kanonSkpd(d.skpd);
    if (kanonKeOrg.has(k)) kanonKeOrg.get(k).jumlah_dataset++;
    else catat('skpd-di-dataset-tidak-ada-di-halaman-organisasi', `"${d.skpd}" (dataset: ${d.slug})`);
  }

  const organizations = [...orgPerKanon.values()];

  // ---- datasets.json, resources.json, rows/ ----
  const datasets = [], resources = [];
  let adaRaw = 0, tanpaRaw = 0, totalBaris = 0, barisKosong = 0;

  for (const d of indeks) {
    const fileRaw = path.join(CONFIG.DIR_RAW, `${d.slug}.json`);
    const dasar = {
      slug: d.slug,
      judul: rapikan(d.judul),
      url: d.url,
      topik: d.topik.toLowerCase(),
      organisasi: kanonSkpd(d.skpd),
      organisasi_kunker: orgPerKanon.get(kanonSkpd(d.skpd))?.kunker ?? null,
      jumlah_dilihat: Number(d.jumlah_dilihat) || 0,
      tahun_di_judul: tahunDariJudul(d.judul),
    };

    if (dasar.tahun_di_judul) {
      catat('tahun-ditulis-di-dalam-judul-bukan-kolom', `${d.slug} -> ${dasar.judul}`);
    }
    if (!fs.existsSync(fileRaw)) {
      tanpaRaw++;
      datasets.push({ ...dasar, id: null, deskripsi: null, metadata: null, tahun_tersedia: [], jumlah_baris: 0, status: 'raw_belum_diambil' });
      continue;
    }

    adaRaw++;
    const raw = JSON.parse(fs.readFileSync(fileRaw, 'utf8'));
    const metadata = parseMetadata(raw.metadata_html ?? '');
    const deskripsi = parseDeskripsi(raw.data_per_tahun?.[''] ?? '');

    // Gabungkan semua tahun jadi satu tabel baris.
    const rows = [];
    const headerTerlihat = new Set();
    for (const tahun of raw.tahun_tersedia ?? []) {
      const { headerAsli, baris } = parseTabelData(raw.data_per_tahun[tahun] ?? '', d.slug, tahun);
      if (headerAsli?.length) headerTerlihat.add(headerAsli.join('|'));
      rows.push(...baris);
    }
    if (headerTerlihat.size > 1) {
      catat('header-kolom-berbeda-antar-tahun-dalam-satu-dataset', `${d.slug}: ${[...headerTerlihat].join(' >< ')}`);
    }

    const berisi = rows.filter((r) => r.nilai !== null && r.nilai !== undefined);
    totalBaris += rows.length;
    if (berisi.length === 0 && rows.length > 0) {
      barisKosong++;
      catat('dataset-terdaftar-tapi-seluruh-nilainya-kosong', `${d.slug} (${rows.length} baris, semua N/A)`);
    }
    if (rows.length === 0) catat('dataset-tanpa-baris-data-sama-sekali', d.slug);

    fs.writeFileSync(path.join(CONFIG.DIR_OUTPUT, 'rows', `${d.slug}.json`), JSON.stringify(rows, null, 2), 'utf8');

    datasets.push({
      ...dasar,
      id: raw.id,
      deskripsi,
      metadata,
      tahun_tersedia: raw.tahun_tersedia ?? [],
      jumlah_baris: rows.length,
      jumlah_baris_berisi: berisi.length,
      status: 'ok',
    });

    // ---- resources ----
    const berkas = path.join(CONFIG.DIR_FILES, `${d.slug}.xls`);
    resources.push({
      dataset_slug: d.slug,
      format: 'xls (HTML table)',   // lihat laporan anomali: bukan XLSX asli
      nama_berkas: `${d.slug}.xls`,
      url_unduh: `${CONFIG.BASE_URL}/dataset/unduh_excel/${d.slug}` +
                 `?tahun=undefined&semester=undefined&triwulan=undefined&bulan=undefined&tipe=excel`,
      ukuran_byte: fs.existsSync(berkas) ? fs.statSync(berkas).size : null,
      tersedia_lokal: fs.existsSync(berkas),
    });

    // Metadata wajib yang kosong.
    for (const k of ['kontak_produsen', 'penanggung_jawab']) {
      if (metadata[k] === null || metadata[k] === undefined) {
        catat(`metadata-"${k}"-kosong`, d.slug);
      }
    }
  }

  const tulis = (nama, isi) =>
    fs.writeFileSync(path.join(CONFIG.DIR_OUTPUT, nama), JSON.stringify(isi, null, 2), 'utf8');

  tulis('organizations.json', organizations);
  tulis('datasets.json', datasets);
  tulis('resources.json', resources);

  // ---- Laporan anomali ----
  const urut = [...anomali].sort((a, b) => b[1].jumlah - a[1].jumlah);
  const laporan = [
    '# Laporan Anomali Kualitas Data',
    '',
    `**Dibuat otomatis oleh** \`scripts/04-normalize.js\`  `,
    `**Tanggal:** ${new Date().toISOString().slice(0, 10)}  `,
    `**Cakupan:** ${indeks.length} dataset di indeks, ${adaRaw} sudah punya data mentah, ${tanpaRaw} belum.`,
    '',
    '## Ringkasan',
    '',
    '| Jenis anomali | Jumlah kasus |',
    '|---|---:|',
    ...urut.map(([j, a]) => `| ${j.replace(/-/g, ' ')} | ${a.jumlah} |`),
    '',
    `Total baris data diproses: **${totalBaris}**.`,
    `Dataset yang seluruh nilainya kosong: **${barisKosong}**.`,
    '',
    '## Rincian dan Contoh Konkret',
    '',
    ...urut.flatMap(([j, a]) => [
      `### ${j.replace(/-/g, ' ')}`,
      '',
      `Ditemukan **${a.jumlah} kasus**. Contoh:`,
      '',
      ...a.contoh.map((c) => `- \`${String(c).replace(/`/g, "'")}\``),
      a.jumlah > a.contoh.length ? `- _...dan ${a.jumlah - a.contoh.length} kasus lain_` : '',
      '',
    ]),
  ].join('\n');

  fs.writeFileSync('docs/05-laporan-anomali.md', laporan, 'utf8');

  console.log('=== Normalisasi selesai ===');
  console.log(`organizations: ${organizations.length}`);
  console.log(`datasets     : ${datasets.length} (raw tersedia: ${adaRaw})`);
  console.log(`resources    : ${resources.length}`);
  console.log(`total baris  : ${totalBaris}`);
  console.log(`jenis anomali: ${anomali.size} -> docs/05-laporan-anomali.md`);
});
