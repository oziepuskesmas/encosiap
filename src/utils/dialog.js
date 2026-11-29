/**
 * Custom In-Panel Modal & Toast untuk ENCO (pengganti alert/confirm/prompt browser)
 * Tema: Clean Midnight Slate & Sky Blue
 */

let toastContainer = null;

function ensureToastContainer() {
  if (toastContainer && document.body.contains(toastContainer)) return toastContainer;
  toastContainer = document.createElement("div");
  toastContainer.id = "enco-toast-container";
  toastContainer.style.cssText = [
    "position: fixed",
    "top: 12px",
    "left: 12px",
    "right: 12px",
    "display: flex",
    "flex-direction: column",
    "gap: 6px",
    "z-index: 99999",
    "pointer-events: none"
  ].join(";");
  document.body.appendChild(toastContainer);
  return toastContainer;
}

export function encoToast(message, type = "info", durationMs = 3200) {
  const container = ensureToastContainer();
  const palette = {
    success: { bg: "rgba(6, 78, 59, 0.96)", border: "rgba(52, 211, 153, 0.55)", color: "#d1fae5", icon: "✓" },
    error: { bg: "rgba(127, 29, 29, 0.96)", border: "rgba(248, 113, 113, 0.55)", color: "#fee2e2", icon: "!" },
    warning: { bg: "rgba(120, 53, 15, 0.96)", border: "rgba(251, 191, 36, 0.55)", color: "#fef3c7", icon: "!" },
    info: { bg: "rgba(15, 23, 42, 0.96)", border: "rgba(56, 189, 248, 0.5)", color: "#e0f2fe", icon: "i" }
  };
  const cfg = palette[type] || palette.info;

  const toast = document.createElement("div");
  toast.style.cssText = [
    `background: ${cfg.bg}`,
    `border: 1px solid ${cfg.border}`,
    `color: ${cfg.color}`,
    "padding: 9px 12px",
    "border-radius: 10px",
    "font-size: 11.5px",
    "line-height: 1.4",
    "display: flex",
    "align-items: flex-start",
    "gap: 8px",
    "box-shadow: 0 10px 26px rgba(2, 6, 23, 0.7)",
    "backdrop-filter: blur(10px)",
    "pointer-events: auto",
    "white-space: pre-line",
    "word-break: break-word",
    "animation: encoToastSlideIn 0.22s cubic-bezier(0.22, 1, 0.36, 1) both"
  ].join(";");

  const badge = document.createElement("span");
  badge.textContent = cfg.icon;
  badge.style.cssText = `width: 18px; height: 18px; border-radius: 999px; background: rgba(255,255,255,0.14); display: inline-flex; align-items: center; justify-content: center; font-size: 10.5px; font-weight: 800; flex-shrink: 0; margin-top: 1px;`;

  const text = document.createElement("span");
  text.textContent = String(message || "");
  text.style.cssText = "flex: 1; font-weight: 500;";

  toast.appendChild(badge);
  toast.appendChild(text);
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.transition = "opacity 0.2s ease, transform 0.2s ease";
    toast.style.opacity = "0";
    toast.style.transform = "translateY(-8px) scale(0.97)";
    setTimeout(() => toast.remove(), 220);
  }, durationMs);
}

function showModal({ mode = "alert", title = "", message = "", defaultValue = "", confirmText = "OK", cancelText = "Batal", danger = false }) {
  return new Promise((resolve) => {
    const existing = document.getElementById("enco-custom-modal-overlay");
    if (existing) existing.remove();

    const overlay = document.createElement("div");
    overlay.id = "enco-custom-modal-overlay";
    overlay.style.cssText = [
      "position: fixed",
      "inset: 0",
      "background: rgba(2, 6, 23, 0.72)",
      "backdrop-filter: blur(6px)",
      "display: flex",
      "align-items: center",
      "justify-content: center",
      "padding: 16px",
      "z-index: 100000",
      "animation: encoModalFadeIn 0.18s ease both",
      "transition: opacity 0.16s ease"
    ].join(";");

    const card = document.createElement("div");
    card.style.cssText = [
      "width: 100%",
      "max-width: 320px",
      "background: linear-gradient(160deg, rgba(30, 41, 59, 0.96), rgba(15, 23, 42, 0.98))",
      "border: 1px solid rgba(56, 189, 248, 0.35)",
      "border-radius: 14px",
      "padding: 16px",
      "box-shadow: 0 20px 44px rgba(2, 6, 23, 0.82)",
      "color: #f8fafc",
      "font-family: var(--font, system-ui, sans-serif)",
      "animation: encoModalPopIn 0.22s cubic-bezier(0.22, 1, 0.36, 1) both",
      "transition: opacity 0.16s ease, transform 0.16s ease"
    ].join(";");

    const header = document.createElement("div");
    header.style.cssText = "display: flex; align-items: center; gap: 10px; margin-bottom: 10px;";

    const iconWrap = document.createElement("div");
    const isWarn = danger || /hapus|kosongkan|keluar|gagal|error|henti|akhir/i.test(String(message));
    iconWrap.style.cssText = `width: 30px; height: 30px; border-radius: 9px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; font-weight: 800; font-size: 14px; background: ${isWarn ? "rgba(239, 68, 68, 0.16)" : "rgba(14, 165, 233, 0.16)"}; border: 1px solid ${isWarn ? "rgba(248, 113, 113, 0.4)" : "rgba(56, 189, 248, 0.4)"}; color: ${isWarn ? "#fca5a5" : "#38bdf8"};`;
    iconWrap.textContent = mode === "confirm" ? "?" : (isWarn ? "!" : "i");

    const titleEl = document.createElement("div");
    titleEl.textContent = title || (mode === "confirm" ? "Konfirmasi" : mode === "prompt" ? "Input" : "Informasi");
    titleEl.style.cssText = "font-size: 13.5px; font-weight: 800; color: #f8fafc;";

    header.appendChild(iconWrap);
    header.appendChild(titleEl);
    card.appendChild(header);

    const msgEl = document.createElement("div");
    msgEl.textContent = String(message || "");
    msgEl.style.cssText = "font-size: 12px; line-height: 1.5; color: #cbd5e1; white-space: pre-line; word-break: break-word; margin-bottom: 14px;";
    card.appendChild(msgEl);

    let inputEl = null;
    if (mode === "prompt") {
      inputEl = document.createElement("input");
      inputEl.type = "text";
      inputEl.value = String(defaultValue || "");
      inputEl.style.cssText = "width: 100%; box-sizing: border-box; padding: 8px 10px; border-radius: 8px; border: 1px solid rgba(56, 189, 248, 0.35); background: rgba(9, 13, 22, 0.9); color: #f8fafc; font-size: 12px; margin-bottom: 14px; outline: none;";
      card.appendChild(inputEl);
    }

    const actions = document.createElement("div");
    actions.style.cssText = "display: flex; align-items: center; justify-content: flex-end; gap: 8px;";

    let closed = false;
    const cleanup = (val) => {
      if (closed) return;
      closed = true;
      document.removeEventListener("keydown", onKey);
      overlay.style.opacity = "0";
      card.style.opacity = "0";
      card.style.transform = "scale(0.95) translateY(6px)";
      setTimeout(() => {
        overlay.remove();
        resolve(val);
      }, 150);
    };

    if (mode === "confirm" || mode === "prompt") {
      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.textContent = cancelText;
      cancelBtn.style.cssText = "padding: 7px 13px; border-radius: 8px; border: 1px solid rgba(148, 163, 184, 0.28); background: rgba(30, 41, 59, 0.85); color: #cbd5e1; font-size: 11.5px; font-weight: 600; cursor: pointer;";
      cancelBtn.addEventListener("click", () => cleanup(mode === "prompt" ? null : false));
      actions.appendChild(cancelBtn);
    }

    const okBtn = document.createElement("button");
    okBtn.type = "button";
    okBtn.textContent = confirmText;
    okBtn.style.cssText = `padding: 7px 14px; border-radius: 8px; border: 1px solid ${isWarn && mode === "confirm" ? "rgba(248, 113, 113, 0.55)" : "rgba(56, 189, 248, 0.6)"}; background: ${isWarn && mode === "confirm" ? "linear-gradient(135deg, #ef4444, #dc2626)" : "linear-gradient(135deg, #0ea5e9, #2563eb)"}; color: #ffffff; font-size: 11.5px; font-weight: 700; cursor: pointer;`;
    okBtn.addEventListener("click", () => {
      if (mode === "prompt") cleanup(inputEl.value);
      else if (mode === "confirm") cleanup(true);
      else cleanup(undefined);
    });
    actions.appendChild(okBtn);
    card.appendChild(actions);

    overlay.appendChild(card);
    document.body.appendChild(overlay);

    const onKey = (ev) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        cleanup(mode === "prompt" ? null : mode === "confirm" ? false : undefined);
      } else if (ev.key === "Enter") {
        ev.preventDefault();
        okBtn.click();
      }
    };
    document.addEventListener("keydown", onKey);
    if (inputEl) setTimeout(() => inputEl.focus(), 30);
    else setTimeout(() => okBtn.focus(), 30);
  });
}

export function encoAlert(message, opts = {}) {
  return showModal({ mode: "alert", message, confirmText: "OK", ...opts });
}

export function encoConfirm(message, opts = {}) {
  return showModal({ mode: "confirm", message, confirmText: "Ya, Lanjutkan", cancelText: "Batal", ...opts });
}

export function encoPrompt(message, defaultValue = "", opts = {}) {
  return showModal({ mode: "prompt", message, defaultValue, confirmText: "Simpan", cancelText: "Batal", ...opts });
}

export function installEncoDialogs() {
  window.encoAlert = encoAlert;
  window.encoConfirm = encoConfirm;
  window.encoPrompt = encoPrompt;
  window.encoToast = encoToast;
  window.alert = (msg) => {
    const text = String(msg || "");
    const isShortToast = !text.includes("\n") && text.length <= 95;
    if (isShortToast) {
      const type = /berhasil|sukses|dimuat|tersimpan/i.test(text)
        ? "success"
        : /gagal|error|tidak valid|salah|belum|wajib/i.test(text)
          ? "warning"
          : "info";
      encoToast(text, type);
      return;
    }
    encoAlert(text);
  };
}
