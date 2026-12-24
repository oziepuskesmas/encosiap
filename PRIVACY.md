# Privacy Policy — ENCO Chrome Extension

**Last Updated:** December 15, 2026

This Privacy Policy describes how the **ENCO** Chrome Extension ("ENCO", "we", or "the Extension") handles user and operational data when used by authorized Puskesmas healthcare staff.

## 1. Purpose of the Extension
ENCO is a productivity and workflow automation tool designed exclusively for authorized Puskesmas staff to assist with patient registration, health screening form entry, and follow-up (*tatalaksana*) workflows on the Indonesian Ministry of Health's SehatIndonesiaKu (CKG) portal (`sehatindonesiaku.kemkes.go.id` and `form.kemkes.go.id`).

## 2. Information We Process
When actively operated by an authorized user, the Extension processes only the data required to perform its core workflow:
- **Authentication & Operator Session Information:** Officer login credentials/session identifiers used to authenticate with the Puskesmas portal (`ckgbankot.web.id`) or registered client accounts on `enco.web.id`, plus active session context from `sehatindonesiaku.kemkes.go.id`. Optionally, the ASIK email and password may be saved locally (only when the operator enables "Ingat akun") to support automatic re-login. The extension may read the ASIK session cookie to confirm that a login actually succeeded, and may mirror it into the normal cookie store so API calls and open tabs share the same session. Login and automation can run directly in the background without manually opening an ASIK tab; a silent background tab (`active: false`) is opened only when required for same-origin API compatibility and closed automatically when finished.
- **Personally Identifiable Information (PII) & Health Screening Data:** Patient registration and screening records (such as name, NIK, date of birth, gender, contact number, and CKG examination/tatalaksana responses) provided by the operator via uploaded Excel files or retrieved from the active portal queue.
- **Local Configuration & Queue State:** Extension preferences (such as delay settings, form rules, and optional proxy configuration), active batch queue progress, and session logs stored locally in `chrome.storage.local` and `chrome.storage.session`.

## 3. How Information Is Used
Processed data is used strictly to:
- Automate patient registration, screening form submission, and follow-up (*tatalaksana*) actions on `sehatindonesiaku.kemkes.go.id` and `form.kemkes.go.id` as initiated by the operator.
- Synchronize operator activity logs and queue statuses with the authorized Puskesmas portal (`ckgbankot.web.id`) or registered ENCO client workspace (`enco.web.id`).
- Maintain session continuity and optionally mitigate HTTP 429 rate limits through operator-configured proxy settings.
- Read the ASIK login captcha image with an AI vision model so automatic login can be completed without the operator typing it.

We **do not** sell, rent, trade, or use any user or patient data for advertising, profiling, or unrelated commercial purposes.

## 4. Data Storage and Security
- Local state and preferences are stored within the browser's extension storage (`chrome.storage.local` / `chrome.storage.session`).
- Communications with `sehatindonesiaku.kemkes.go.id`, `form.kemkes.go.id`, and `ckgbankot.web.id` occur over HTTPS.
- Data is retained only as long as necessary for operational logging and queue recovery, and users may clear local extension data at any time via the extension interface or browser settings.

## 5. Third-Party Services
The Extension communicates only with the official Ministry of Health portals (`sehatindonesiaku.kemkes.go.id`, `form.kemkes.go.id`), the Puskesmas operational portal (`ckgbankot.web.id`), the ENCO client portal (`enco.web.id`), GitHub (`raw.githubusercontent.com`) for version checks, an AI vision endpoint (`api.relayrouter.ai`, for captcha reading and optional AI features), and optional endpoints explicitly configured by the operator.

To encrypt API payloads and maintain background queue stability without requiring a visible ASIK tab, the extension bundles the portal's own JavaScript crypto modules (executed locally inside the extension's Service Worker) and uses `declarativeNetRequestWithHostAccess` + an optional offscreen document (`offscreen.html`) strictly for extension-initiated requests to `sehatindonesiaku.kemkes.go.id` and background queue keep-alive.

## 6. Contact
If you have questions or requests regarding this Privacy Policy or data handling, please contact the developer:
- **Developer:** Mochamad Fauzie, S.Gz (Puskesmas Banjaran Kota)
- **Repository:** https://github.com/oziepuskesmas/encosiap
