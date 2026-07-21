// ============================================================
// KONFIGURASI TERPUSAT — semua angka & path ada di sini saja.
// Jangan menyebar magic number di tengah kode skrip lain.
// ============================================================

export const CONFIG = {
  // --- Sumber ---
  BASE_URL: 'https://satudata.sulselprov.go.id',

  // --- Etika & rate limit (Bagian 3 briefing) ---
  // Jeda dasar dinaikkan dari 2 ke 4 detik setelah insiden 21 Juli 2026:
  // situs melambat saat dikunjungi dengan jeda 2 detik. Minimum briefing
  // adalah 1-2 detik; lebih lambat selalu boleh, lebih cepat tidak.
  JEDA_MS: 4000,

  // --- Rem otomatis (adaptif) ---
  // Skrip mengukur waktu respons dan melambat sendiri bila server terlihat
  // kepayahan, lalu berhenti total kalau tetap parah. Ini yang membedakan
  // "melanjutkan dengan aman" dari sekadar menjalankan ulang.
  ADAPTIF_AKTIF: true,

  // Ambang dikalibrasi terhadap BASELINE TERUKUR, bukan angka tebakan.
  //
  // Baseline pertama (21 Juli 2026 pukul 12.57) = 1,77 detik. Angka itu
  // ternyata terlalu optimistis: satu pengukuran saat situs kebetulan ngebut.
  // Pengukuran ulang pukul 19.00 hari yang sama, saat situs sepi, memberi
  // 5,76 / 5,80 / 6,64 detik -> rata-rata 6,07 detik dan STABIL (tidak ada
  // 403/429, tidak ada request gagal). Jadi ~6 detik adalah kecepatan wajar
  // situs ini, bukan tanda kepayahan. Ambang dinaikkan mengikuti fakta itu.
  //
  // Yang TIDAK diubah: jeda 4 detik dan penghentian total saat 403/429.
  // Rem tetap AKTIF (jangan dimatikan) — inilah yang sudah dua kali
  // menyelamatkan kita dari terus menembak server yang kepayahan.
  // Ambang dilonggarkan untuk jam sepi (dini hari), tapi tetap ada batas:
  // 90 detik/request bukan "wajar", itu tandanya database di baliknya
  // sedang bermasalah. 30 detik masih longgar dibanding siang (20 detik)
  // tapi tetap memberi kesempatan berhenti kalau situs benar-benar hang.
  BASELINE_MS: 8000,
  AMBANG_LAMBAT_MS: 15000,    // malam -> perlambat
  AMBANG_PULIH_MS: 12000,     // malam -> normal lagi
  AMBANG_BAHAYA_MS: 30000,    // dini hari lebih longgar dari siang, tapi tetap ada batas
  JEDA_MAKS_MS: 30000,        // jeda tertinggi sebelum menyerah
  JENDELA_UKUR: 5,            // jumlah request terakhir yang dirata-rata

  JEDA_RETRY_MS: 2000,    // basis backoff eksponensial saat gagal
  MAKS_PERCOBAAN: 3,      // percobaan per request sebelum dicatat gagal
  // 60 detik, bukan 30. Saat crawl 21 Juli 2026 ada request yang menembus
  // 30 detik lalu diputus sendiri oleh skrip, padahal server masih sehat
  // (tidak ada 403/429, request lain normal ±1,8 detik). Timeout terlalu
  // ketat justru memaksa retry dan menambah beban server.
  TIMEOUT_MS: 60000,
  USER_AGENT: 'SatuDataResearchBot/1.0 (+kontak: nayrbryangaming3@gmail.com)',

  // Status yang berarti "server menolak" -> HENTIKAN TOTAL, lapor pembimbing.
  STATUS_HENTIKAN: [403, 429],

  // --- Ekspektasi dari briefing (untuk verifikasi) ---
  TOTAL_DATASET_HARAPAN: 415,
  TOTAL_ORGANISASI_HARAPAN: 57,
  HALAMAN_TERAKHIR: 47,

  // --- Path ---
  DIR_DATA: 'data',
  DIR_RAW: 'raw',
  DIR_FILES: 'files',
  DIR_OUTPUT: 'output',
  DIR_LOGS: 'logs',
  DIR_CONTOH_RESPONSE: 'docs/contoh-response',

  FILE_INDEKS: 'data/datasets-index.csv',
  FILE_ORGANISASI: 'data/organizations.csv',
  FILE_GAGAL: 'logs/gagal.csv',
  FILE_UNDUHAN: 'logs/unduhan.csv',
};
