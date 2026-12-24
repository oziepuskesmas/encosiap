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

/**
 * Format tanggal (YYYY-MM-DD, ISO timestamp, Date, atau dd/mm/yyyy) menjadi tampilan dd-mm-yyyy.
 * Tidak mengubah nilai ISO internal yang dikirim ke API ASIK.
 */
export function formatIsoToDmy(val) {
  if (val === null || val === undefined) return "";
  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return "";
    const dd = String(val.getDate()).padStart(2, "0");
    const mm = String(val.getMonth() + 1).padStart(2, "0");
    return `${dd}-${mm}-${val.getFullYear()}`;
  }
  const s = String(val).trim();
  if (!s || s === "-") return s;

  const isoMatch = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})(?:$|[\sT])/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${String(d).padStart(2, "0")}-${String(m).padStart(2, "0")}-${y}`;
  }

  const dmyMatch = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    return `${String(d).padStart(2, "0")}-${String(m).padStart(2, "0")}-${y}`;
  }

  return s;
}

let _globalDateObserverInstalled = false;

/**
 * Upgrade 1 elemen <input type="date"> agar selalu menampilkan format dd-mm-yyyy
 * di atas input native (sambil tetap menyimpan .value ISO YYYY-MM-DD untuk API/storage).
 */
export function enhanceDateInput(input) {
  if (typeof document === "undefined") return;
  if (!input || input.tagName !== "INPUT" || input.type !== "date") return;
  if (input.dataset.dmyEnhanced === "1") return;
  if (!input.parentNode) return;

  input.dataset.dmyEnhanced = "1";
  input.classList.add("enco-date-input");

  const wrap = document.createElement("span");
  wrap.className = "enco-date-wrap";
  if (input.classList.contains("report-date-input")) {
    wrap.classList.add("enco-date-wrap--compact");
  }

  const displayEl = document.createElement("span");
  displayEl.className = "enco-date-display";
  displayEl.setAttribute("aria-hidden", "true");
  if (input.style.fontSize) {
    displayEl.style.fontSize = input.style.fontSize;
  }

  input.parentNode.insertBefore(wrap, input);
  wrap.appendChild(input);
  wrap.appendChild(displayEl);

  const nativeDesc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");

  const syncDisplay = () => {
    const raw = nativeDesc ? nativeDesc.get.call(input) : input.value;
    const formatted = formatIsoToDmy(raw);
    if (formatted) {
      displayEl.textContent = formatted;
      displayEl.classList.remove("enco-date-display--empty");
    } else {
      displayEl.textContent = "dd-mm-yyyy";
      displayEl.classList.add("enco-date-display--empty");
    }
  };

  if (nativeDesc && nativeDesc.configurable) {
    Object.defineProperty(input, "value", {
      configurable: true,
      get() {
        return nativeDesc.get.call(this);
      },
      set(v) {
        nativeDesc.set.call(this, v);
        syncDisplay();
      }
    });
  }

  input.addEventListener("input", syncDisplay);
  input.addEventListener("change", syncDisplay);
  input.addEventListener("click", () => {
    try { input.showPicker?.(); } catch (_) {}
  });

  syncDisplay();
}

/**
 * Aktifkan tampilan dd-mm-yyyy untuk semua <input type="date"> saat ini maupun yang
 * dirender dinamis di semua menu.
 */
export function initGlobalDateInputs(root = document) {
  if (typeof document === "undefined") return;
  const scan = (node) => {
    if (!node || node.nodeType !== 1) return;
    if (node.tagName === "INPUT" && node.type === "date") {
      enhanceDateInput(node);
      return;
    }
    if (typeof node.querySelectorAll === "function") {
      node.querySelectorAll('input[type="date"]').forEach(enhanceDateInput);
    }
  };

  scan(root === document ? document.documentElement : root);

  if (!_globalDateObserverInstalled && typeof MutationObserver !== "undefined" && document.body) {
    _globalDateObserverInstalled = true;
    const obs = new MutationObserver(mutations => {
      for (const m of mutations) {
        for (const added of m.addedNodes) {
          if (added.nodeType === 1) scan(added);
        }
      }
    });
    obs.observe(document.body, { childList: true, subtree: true });
  }
}
