/**
 * Shim pengganti modul validasi zod milik situs (chunk `BN__QLmq.js`).
 * Hanya `{csk, spk}` yang divalidasi; cukup bentuk dan keduanya string.
 */

export function c(shape) {
  const keys = Object.keys(shape || {});
  return {
    isValid(value) {
      if (!value || typeof value !== "object") return false;
      for (const key of keys) {
        if (typeof value[key] !== "string" || value[key].length === 0) return false;
      }
      return true;
    }
  };
}

export function a() {
  return { required: () => ({}) };
}
