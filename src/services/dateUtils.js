/**
 * dateUtils.js
 * Helper tanggal lokal (WIB / waktu sistem) agar pergantian hari tepat di jam 00:00,
 * serta resolver tanggal dinamis untuk antrian yang berjalan melewati tengah malam.
 */

export function getLocalTodayIso(dateObj = new Date()) {
  const d = dateObj instanceof Date ? dateObj : new Date(dateObj);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0")
  ].join("-");
}

export function getLocalDateOffsetIso(daysOffset = 0, baseDate = new Date()) {
  const d = new Date(baseDate.getTime() + daysOffset * 86400000);
  return getLocalTodayIso(d);
}

/**
 * Buat resolver tanggal per-pasien:
 * - Jika saat mulai tanggal yang dipilih adalah hari ini (atau kosong),
 *   maka setiap pemanggilan setelah lewat jam 00:00 otomatis mengikuti tanggal hari baru.
 * - Jika user sengaja memilih tanggal lampau (backdate), tanggal tetap dikunci ke pilihan user.
 */
export function createAutoDateResolver(selectedDate = "") {
  const startLocalDate = getLocalTodayIso();
  const normalized = String(selectedDate || "").trim().slice(0, 10);
  const autoRollover = !normalized || normalized === startLocalDate;

  return () => (autoRollover ? getLocalTodayIso() : normalized);
}
