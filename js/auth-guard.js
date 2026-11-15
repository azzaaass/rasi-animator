// auth-guard.js
// Shared PIN validation + route protection logic.
// Digunakan oleh index.html dan semua halaman di pages/ kecuali view_pin.html (PIN pelanggan)
// supaya logikanya tidak duplikat di setiap file.
// Password admin untuk pages/view_pin.html ada terpisah di admin-guard.js.

import { PIN_LIST } from "./pin-data.js";

// Dihitung relatif terhadap file ini (js/), jadi tetap benar dari index.html maupun pages/*.html
const LOGIN_PAGE = new URL("../index.html", import.meta.url).href;

/**
 * Cek apakah sebuah PIN valid & masih dalam rentang aktif.
 * Satu kode bisa tercatat lebih dari sekali di periode berbeda, jadi semua entrinya dicek:
 * cukup salah satu periode yang sedang aktif.
 */
export function validatePin(pin) {
  const today = new Date().setHours(0, 0, 0, 0);
  const day = (date) => new Date(date).setHours(0, 0, 0, 0);

  const matches = PIN_LIST.filter((item) => item.code === pin);
  if (!matches.length) return { ok: false, msg: "PIN tidak ditemukan." };

  if (matches.some((item) => day(item.active_at) <= today && today <= day(item.expires_at))) {
    return { ok: true };
  }
  if (matches.some((item) => today < day(item.active_at))) return { ok: false, msg: "PIN belum aktif." };
  return { ok: false, msg: "PIN sudah kedaluwarsa." };
}

/**
 * Panggil di setiap halaman terproteksi (pages/*.html kecuali view_pin.html).
 * Body halaman diberi class Tailwind "invisible" secara default di HTML.
 * Jika PIN valid -> class "invisible" dilepas sehingga halaman tampil.
 * Jika tidak valid -> hapus cache & redirect ke index.html (halaman tetap invisible).
 */
export function requireAuth() {
  const savedPin = localStorage.getItem("rasi_pin");
  const accessFlag = localStorage.getItem("rasi_access");

  if (!savedPin || accessFlag !== "allowed") {
    kickOut();
    return false;
  }

  const res = validatePin(savedPin);
  if (!res.ok) {
    kickOut();
    return false;
  }

  // Auth OK -> tampilkan halaman
  document.body.classList.remove("invisible");
  return true;
}

function kickOut() {
  localStorage.removeItem("rasi_pin");
  localStorage.removeItem("rasi_access");
  window.location.replace(LOGIN_PAGE);
}

/**
 * Logout manual dari tombol "Keluar" di navbar.
 */
export function logout() {
  localStorage.removeItem("rasi_pin");
  localStorage.removeItem("rasi_access");
  window.location.replace(LOGIN_PAGE);
}
