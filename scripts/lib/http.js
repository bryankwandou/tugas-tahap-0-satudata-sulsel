// ============================================================
// Lapisan HTTP bersama.
//
// Tiga hal yang TIDAK BOLEH diubah tanpa izin pembimbing:
//   1. jeda() setelah setiap request  -> beban server
//   2. request selalu berurutan (await), tidak pernah paralel
//   3. status 403/429 -> proses berhenti total, bukan retry
// ============================================================

import { CONFIG } from '../../config.js';

/** Penanda bahwa server menolak kita. Ditangkap di level paling atas. */
export class ServerMenolakError extends Error {
  constructor(status, url) {
    super(
      `HENTIKAN — server menolak dengan HTTP ${status} pada ${url}. ` +
      `Sesuai aturan Bagian 3 no.6: hentikan pekerjaan dan lapor ke pembimbing.`
    );
    this.name = 'ServerMenolakError';
    this.status = status;
  }
}

/** Server sehat tapi kepayahan. Berhenti juga, sama seperti kena 403/429. */
export class ServerKepayahanError extends Error {
  constructor(rata) {
    super(
      `HENTIKAN — situs melambat drastis (rata-rata ${(rata / 1000).toFixed(1)} detik ` +
      `per request, ambang bahaya ${CONFIG.AMBANG_BAHAYA_MS / 1000} detik). ` +
      `Sesuai aturan Bagian 3 no.6: hentikan pekerjaan dan lapor ke pembimbing.`
    );
    this.name = 'ServerKepayahanError';
  }
}

export const jeda = (ms = CONFIG.JEDA_MS) =>
  new Promise((r) => setTimeout(r, ms));

/**
 * Rem otomatis: mengukur waktu respons beberapa request terakhir, lalu
 * memperlambat diri sendiri kalau server terlihat kepayahan — dan berhenti
 * total kalau tetap parah.
 *
 * Alasannya: waktu insiden 21 Juli 2026, skrip tetap menekan server dengan
 * kecepatan sama meski respons sudah 30 detik. Yang benar adalah mundur
 * sendiri sebelum diminta.
 */
class RemOtomatis {
  constructor() {
    this.riwayat = [];
    this.jedaKini = CONFIG.JEDA_MS;
  }

  get rataRata() {
    if (!this.riwayat.length) return 0;
    return this.riwayat.reduce((a, b) => a + b, 0) / this.riwayat.length;
  }

  catat(durasiMs) {
    if (!CONFIG.ADAPTIF_AKTIF) return;

    this.riwayat.push(durasiMs);
    if (this.riwayat.length > CONFIG.JENDELA_UKUR) this.riwayat.shift();
    if (this.riwayat.length < CONFIG.JENDELA_UKUR) return; // data belum cukup

    const rata = this.rataRata;

    if (rata > CONFIG.AMBANG_BAHAYA_MS) throw new ServerKepayahanError(rata);

    if (rata > CONFIG.AMBANG_LAMBAT_MS && this.jedaKini < CONFIG.JEDA_MAKS_MS) {
      this.jedaKini = Math.min(this.jedaKini * 2, CONFIG.JEDA_MAKS_MS);
      console.warn(
        `  [rem] server melambat (rata-rata ${(rata / 1000).toFixed(1)}s) — ` +
        `jeda dinaikkan ke ${this.jedaKini / 1000}s`
      );
    } else if (rata < CONFIG.AMBANG_PULIH_MS && this.jedaKini > CONFIG.JEDA_MS) {
      this.jedaKini = Math.max(this.jedaKini / 2, CONFIG.JEDA_MS);
      console.log(
        `  [rem] server pulih (rata-rata ${(rata / 1000).toFixed(1)}s) — ` +
        `jeda diturunkan ke ${this.jedaKini / 1000}s`
      );
    }
  }
}

/**
 * Sesi HTTP sekuensial dengan cookie jar sederhana.
 * Cookie dibutuhkan karena situs memakai Laravel: CSRF _token hanya
 * valid bila dipasangkan dengan cookie session yang menerbitkannya.
 */
export class Sesi {
  constructor() {
    this.cookies = new Map();
    this.jumlahRequest = 0;
    this.rem = new RemOtomatis();
  }

  #headerCookie() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  }

  #simpanCookie(res) {
    const raw = res.headers.getSetCookie?.() ?? [];
    for (const baris of raw) {
      const [pasangan] = baris.split(';');
      const idx = pasangan.indexOf('=');
      if (idx > 0) {
        this.cookies.set(pasangan.slice(0, idx).trim(), pasangan.slice(idx + 1).trim());
      }
    }
  }

  /**
   * Satu request mentah. Selalu diakhiri jeda — termasuk saat gagal.
   * @returns {Promise<{status:number, teks:string, buffer:Buffer, headers:Headers}>}
   */
  async #sekali(url, { method = 'GET', body = null } = {}) {
    const headers = {
      'User-Agent': CONFIG.USER_AGENT,
      'Accept-Language': 'id-ID,id;q=0.9',
    };
    const cookie = this.#headerCookie();
    if (cookie) headers['Cookie'] = cookie;
    if (body) {
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
      headers['X-Requested-With'] = 'XMLHttpRequest';
    }

    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), CONFIG.TIMEOUT_MS);
    const mulai = Date.now();
    try {
      const res = await fetch(url, { method, headers, body, signal: ac.signal, redirect: 'follow' });
      this.jumlahRequest++;
      this.#simpanCookie(res);

      if (CONFIG.STATUS_HENTIKAN.includes(res.status)) {
        throw new ServerMenolakError(res.status, url);
      }

      const buffer = Buffer.from(await res.arrayBuffer());
      return { status: res.status, teks: buffer.toString('utf8'), buffer, headers: res.headers };
    } finally {
      clearTimeout(t);
      // Request yang gagal/timeout dihitung sebagai "selambat batas timeout",
      // supaya rem tetap bereaksi meski responsnya tidak pernah sampai.
      this.rem.catat(Math.min(Date.now() - mulai, CONFIG.TIMEOUT_MS));
      await jeda(this.rem.jedaKini); // WAJIB — jangan pernah dihapus
    }
  }

  /** Request dengan retry + backoff eksponensial. 403/429 tidak pernah di-retry. */
  async minta(url, opsi = {}) {
    let terakhir;
    for (let percobaan = 0; percobaan < CONFIG.MAKS_PERCOBAAN; percobaan++) {
      try {
        const r = await this.#sekali(url, opsi);
        if (r.status >= 500) throw new Error(`HTTP ${r.status}`);
        if (r.status >= 400) { r.gagalKlien = true; return r; }
        return r;
      } catch (e) {
        // Dua-duanya sinyal "mundur", bukan gangguan sesaat — jangan di-retry.
        if (e instanceof ServerMenolakError) throw e;
        if (e instanceof ServerKepayahanError) throw e;
        terakhir = e;
        const tunggu = CONFIG.JEDA_RETRY_MS * 2 ** percobaan;
        console.warn(`  [gagal ${percobaan + 1}/${CONFIG.MAKS_PERCOBAAN}] ${e.message} — tunggu ${tunggu / 1000}s`);
        await jeda(tunggu);
      }
    }
    throw terakhir;
  }

  get(url) {
    return this.minta(url);
  }

  post(url, data) {
    return this.minta(url, { method: 'POST', body: new URLSearchParams(data).toString() });
  }
}
