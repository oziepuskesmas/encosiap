# Security audit (INCOMPLETE) — 43 of 43 source units reviewed; 86 findings

- Status: INCOMPLETE — 43 of 43 source units reviewed.
- Findings 86 (critical 0, high 20, medium 15, low 51; 1 with the second check unclear; 38 not checked). Primitives 5. Facts for the owners 21. Refuted and not security 7.
- Commit `2f72bb5d4ba9f4e72f2bf2fbe27ddbda26c0680a`. Model `arxpay/deepseek-v4.1-flash-1214-uncensored`. Skill `095116d14429`.
- Steps: unit review (43 of 43 units); second check; no pass.
- Not run: cross-unit pass, round 2; lifecycle pass; entry-point pass; history lens; dependency reachability; dependency parsers; chain step; dependency check.
- Lenses: companion sections in 43 of 43 unit packets; stated invariants: no record.
- Scope: `android-app`, `desktop-app`, `desktop-tauri`. No finding of a pass is outside it.
- Location check against the checkout: 81 ok, 0 soft, 5 bad.
- Each finding is a source claim of a model; the second check is a model too. Read the code at the cited line before you act.
- For important code, run the audit again into another directory and merge: `final-report.cjs --out <this dir> --also <other dir>`.

## Gaps

- 38 findings have no second check (unit review 38): run the second check of each step, then this report again.
- 5 findings cite a file or line that does not exist.
- The cross-unit pass did not run.
- The variant search did not run: 34 findings need it (UNIT-REVIEW.md, Variant search): F-c309071da2, F-77c28a81ac, F-ee98446ee5, F-ec4975fb5d, F-d485d36969, F-01b743cf6c, F-9ce77862d3, F-c7329b7337, F-3b81054b2c, F-2e950dadec, and 24 more.

## Findings

### 1. Report sidebar renders patient fields from cloud/local data with raw innerHTML

high · confidence high · second check: confirmed · `desktop-app/www/src/popup.js:2447` · unit review · F-c309071da2

- Attacker: The remote CKG/enco API \(or any party that supplies patient records, e.g. an uploaded roster\) that controls fields such as nama, nik, sekolah, reason, faskesPemeriksa, waktuEksekusi or ticketNumber in the session data.
- Path: CKG API session detail \(reportService.js:359-370 sets rawList from detailData.session.data; historyService.js:281-286 also caches it\) -&gt; reportService.js:265-290 copies nama, nik, sekolah, reason, faskesPemeriksa, layanan, ticketNumber and waktuEksekusi without escaping -&gt; popup.js:2516 renderReportSidebar calls getReportData\(menu\) -&gt; popup.js:2434-2475 builds card.innerHTML directly from those fields, including title="${item.nama}" and ${item.reason}.
- Missing control: HTML escaping of every interpolated field \(and attribute-safe escaping for title\) before assignment to innerHTML; textContent/DOM construction is not used.
- Impact: Stored script execution in the privileged popup page \(Chromium extension page/Electron renderer\) when the report drawer renders the record; scripts can read chrome.storage.local secrets such as the remembered ENCO Web password \(popup.js:1087\) and call exposed bridges such as window.encoDesktop or the Capacitor EncoNative plugin.
- Fix: Render these fields with textContent or a DOM builder, or HTML-escape every field and attribute value \(including quotes\) before inserting into card.innerHTML.
- Second check: confirmed. normalizeReportItem copies the raw fields \(reportService.js:268-283\) and renderReportItemsList assigns the unescaped template to card.innerHTML including a title attribute \(popup.js:2447-2475\); main.js serves no Content-Security-Policy header. (`G:/My Drive/GitHub/encosiap/desktop-app/www/src/popup.js:2447`) Gain: Arbitrary JavaScript in the privileged Electron renderer \(and extension page\) when the report renders; reads chrome.storage.local \(including the remembered Web password\) and calls window.encoDesktop bridge methods.. Blast radius: other-users.

### 2. History sidebar renders entry metadata with raw innerHTML \(server rows and imported JSON\)

high · confidence high · second check: confirmed · `desktop-app/www/src/popup.js:2758` · unit review · F-77c28a81ac

- Attacker: The remote CKG/enco session-list API that supplies fileName/counts in session rows, or a party supplying a crafted history JSON file that the operator imports.
- Path: Server rows: historyService.js:255-270 fetches sessions and maps row.fileName via historyService.js:120 -&gt; stored in chrome.storage.local. Imported JSON: historyService.js:813-848 stores arbitrary objects from the imported file without field validation. In both cases popup.js:2668-2669 loads the list via getLocalHistory and popup.js:2719-2726, 2753-2758, 2765-2806 insert entry.dateStr, entry.fileName \(into text and title attribute\) and numeric stat fields directly into innerHTML.
- Missing control: Escaping or textContent rendering of history entry fields before they are placed into innerHTML/title attributes; importHistoryData does not validate or sanitize fields.
- Impact: Stored or imported script execution in the privileged popup page when the history drawer is opened or rendered; the script gains access to chrome.storage.local \(remembered passwords, sessions\) and window.encoDesktop/Capacitor bridges.
- Fix: Build the history card rows with textContent/DOM nodes or escape entry.dateStr, entry.fileName and all stat values \(including quotes for attribute contexts\) before assigning innerHTML.
- Second check: confirmed. renderHistorySidebar interpolates entry.dateStr, entry.fileName \(in text and a title attribute\) and the stat fields directly into innerHTML \(popup.js:2719-2806\), and historyService stores server/imported row fields without escaping. (`G:/My Drive/GitHub/encosiap/desktop-app/www/src/popup.js:2758`) Gain: Arbitrary JavaScript in the privileged Electron renderer when the history sidebar renders the entry; reads chrome.storage and calls window.encoDesktop bridge methods.. Blast radius: other-users.

### 3. Hardcoded RelayRouter/Gemini API key shipped in client bundle

high · confidence high · second check: confirmed · `desktop-app/www/src/services/aiService.js:8` · unit review · F-ee98446ee5

- Attacker: Anyone who obtains the distributed desktop/extension bundle \(the file is copied into the shipped www directory\) and reads the source.
- Path: DEFAULT\_AI\_CONFIG.apiKey literal \(aiService.js:8\) is merged into every config by getAiConfig \(aiService.js:22,30\) and sent as the x-goog-api-key header to api.relayrouter.ai in testAiConnection \(aiService.js:59\), detectExcelMappingWithAI \(aiService.js:443\) and solveAsikCaptcha \(aiService.js:540\).
- Missing control: The API key is not kept server-side or restricted per user/installation; a single long-lived secret \(prefix 'sk-yk'\) is embedded in readable client code.
- Impact: The attacker can call RelayRouter/Gemini with the owner's key, consuming the owner's quota/billing and potentially reaching other endpoints on the same account.
- Fix: Proxy AI calls through the owner's backend, or ship a per-user key with limits; rotate the exposed key and remove it from source.
- Second check: confirmed. DEFAULT\_AI\_CONFIG.apiKey is a literal sk-yk key at aiService.js:8; getAiConfig returns it as the default and it is sent in the x-goog-api-key header by testAiConnection, detectExcelMappingWithAI and solveAsikCaptcha. (`G:/My Drive/GitHub/encosiap/desktop-app/www/src/services/aiService.js:8`) Gain: Use of the owner's RelayRouter/Gemini API key \(prefix sk-yk\) in API requests, consuming the owner's quota/billing and any models allowed to that key.. Blast radius: other-users.

### 4. Remote patient fields interpolated unescaped into patient-list innerHTML

high · conditional · confidence high · second check: confirmed · `desktop-app/www/src/tabs/daftar-layani.js:380` · unit review · F-ec4975fb5d

- **Holds if:** The remote CKG Bankot server returns queue fields without HTML-encoding them.
- Attacker: The remote CKG Bankot queue source \(ckgbankot.web.id server response, or any party able to submit a row to the petugas queue\), controlling patient fields such as nama, sekolah, kelas, ticketNumber and error text.
- Path: fetchBotQueueFromCkgbankot returns server rows \(desktop-app/www/src/services/encoSyncService.js:386-404\) -&gt; daftar-layani.js:723-728 spreads each row and runs sanitizeName on nama only \(aiService.js:248-264 strips honorifics, does not HTML-escape\) -&gt; filterValidIdentityRows accepts names containing markup \(aiService.js:169 requires only two letters\) -&gt; patients = validRows and renderList\(\) \(daftar-layani.js:743-752\) -&gt; getRowParts/renderRowInner interpolate p.\_errorMsg, p.\_progressMsg, p.sekolah/kelas, p.nama, p.nik and p.ticketNumber into HTML strings \(daftar-layani.js:332,338,375,380,383\) -&gt; innerHTML \(daftar-layani.js:522 and 497\). The Excel and restored-log paths reach the same sink \(daftar-layani.js:858,911,930; 1064-1079\).
- Missing control: No HTML escaping of patient fields before concatenating them into the innerHTML template; sanitizeName only trims titles.
- Impact: Attacker markup executes script in the Electron renderer origin app:​//enco \(main.js:321-327 sets no CSP header and www/index.html has no CSP meta tag\), so it can call the preload bridge window.encoDesktop.cookiesGetAll/httpRequest/openExternal \(preload.js:7-13\) and read chrome.storage, exposing ASIK session cookies, ENCO session tokens, the AI API key and patient/history data.
- Fix: Escape HTML for every dynamic field in getRowParts/renderRowInner \(or build the row nodes with textContent\) before assigning innerHTML.
- Second check: confirmed. fetchBotQueueFromCkgbankot returns raw rows, daftar-layani applies sanitizeName only to nama, filterValidIdentityRows accepts names containing markup, and renderRowInner interpolates p.nama/\_errorMsg/\_progressMsg/sekolah/kelas/nik/ticketNumber into innerHTML without escaping. (`G:/My Drive/GitHub/encosiap/desktop-app/www/src/tabs/daftar-layani.js:380`) Gain: Arbitrary JavaScript in the Electron renderer origin app:​//enco \(no CSP\) via patient row fields; calls window.encoDesktop.cookiesGetAll/httpRequest/openExternal and reads chrome.storage \(ASIK/ENCO sessions, AI key, patient data\).. Blast radius: other-users.

### 5. Stored DOM XSS via unescaped patient record fields in pelayanan-instan innerHTML

high · confidence high · second check: confirmed · `desktop-app/www/src/tabs/pelayanan-instan.js:1787` · unit review · F-d485d36969

- Attacker: A remote party controlling patient or queue fields \(for example a patient name, school, or class returned by the CKG Bankot queue or ASIK live scan, or an author of an uploaded Excel workbook\) whose data the operator loads.
- Path: Remote queue/ASIK response or Excel row -&gt; handleLoadFromCkgBankot records at lines 1136-1167 / executeAsikLiveScan lines 1030-1100 / Excel parse lines 256-303 -&gt; records array -&gt; renderPatientList interpolates item.nama, item.nik, item.nomorTiket, item.sourceTab, item.\_progressMsg, item.\_errorMsg, sekolah, and kelas into HTML at lines 1764-1792 and 1814-1821 without escaping -&gt; containerEl.innerHTML at line 1832; the Electron window loads www/index.html \(desktop-app/main.js:490\) without a CSP \(manifest.json:25 applies to extension pages only\), so injected inline handlers execute. The same unescaped pattern appears in buildSessionHistoryHtml at lines 538 and 567.
- Missing control: HTML and attribute escaping of record and session fields before template-literal interpolation into innerHTML.
- Impact: Script execution in the operator's Electron renderer; the attacker can use the preload bridge window.encoDesktop \(encoDesktop.httpRequest, cookiesGetAll/cookiesSet, saveFile, openExternal\) and read or alter operator session data and automation state.
- Fix: Add a shared escapeHtml/escapeAttr helper and apply it to every interpolated record and session field, including attribute values such as title, aria-label, and option values, in renderPatientList and buildSessionHistoryHtml; alternatively build DOM nodes with textContent.
- Second check: confirmed. renderPatientList interpolates item.nama, nik, nomorTiket, sourceTab, \_progressMsg, \_errorMsg and sekolah/kelas into containerEl.innerHTML without escaping \(pelayanan-instan.js:1763-1792, 1814-1832\), and buildSessionHistoryHtml does the same \(538, 567\). (`G:/My Drive/GitHub/encosiap/desktop-app/www/src/tabs/pelayanan-instan.js:1787`) Gain: Arbitrary JavaScript in the operator's Electron renderer when the patient list or session history renders; access to window.encoDesktop bridge \(cookies, HTTP, files\) and operator/session data.. Blast radius: other-users.

### 6. Stored DOM XSS in report cards from unescaped patient fields

high · confidence high · second check: confirmed · `desktop-tauri/www/src/popup.js:2455` · unit review · F-01b743cf6c

- Attacker: A remote ckgbankot/ASIK server or supplier of the imported Excel/cloud patient data that controls patient fields such as nama, sekolah, reason, faskesPemeriksa, or layanan.
- Path: Cloud session detail or local patient records \(reportService.js:357-361, reportService.js:420\) -&gt; normalizeReportItem copies nama, sekolah, reason, faskesPemeriksa and layanan without HTML escaping \(reportService.js:268-281\) -&gt; renderReportItemsList interpolates them into card.innerHTML, including a title attribute and text \(popup.js:2451-2479\) -&gt; WebView parses the HTML; desktop-tauri/src-tauri/tauri.conf.json:27 sets csp null and line 10 enables withGlobalTauri, so inline handlers run with window.\_\_TAURI\_\_.
- Missing control: HTML escaping \(and attribute-quote escaping\) before interpolating report item fields into innerHTML, or using textContent and attribute setters.
- Impact: Arbitrary JavaScript runs in the Tauri WebView when the report renders and can invoke native commands such as enco\_http\_request or enco\_cookies\_get\_all to read or submit ASIK session cookies and patient data.
- Fix: Escape every interpolated report field, or build the card DOM with textContent and setAttribute, before assigning card.innerHTML.
- Second check: confirmed. normalizeReportItem copies raw nama/sekolah/faskesPemeriksa/layanan/reason and renderReportItemsList interpolates them into card.innerHTML \(popup.js:2451-2479\); tauri.conf.json:27 sets csp null. (`G:/My Drive/GitHub/encosiap/desktop-tauri/www/src/popup.js:2455`) Gain: Arbitrary JavaScript in the Tauri WebView \(csp null, withGlobalTauri true\) when the report renders; can invoke Tauri commands such as enco\_http\_request/enco\_cookies\_get\_all and read session/patient data.. Blast radius: other-users.

### 7. Stored DOM XSS in history sidebar from unescaped cloud/imported history metadata

high · confidence high · second check: confirmed · `desktop-tauri/www/src/popup.js:2762` · unit review · F-9ce77862d3

- Attacker: A remote cloud history API \(ckgbankot Cloud R2 or ENCO Web\) or an imported history JSON file that controls entry.fileName, dateStr, or count fields.
- Path: Cloud history rows \(historyService.js:259-270 and normalizeCloudSessionRow at historyService.js:116-123\) or imported JSON \(historyService.js:813-848\) -&gt; getLocalHistory returns entry \(historyService.js:368\) -&gt; renderHistorySidebar inserts entry.dateStr \(popup.js:2728\), entry.fileName into a title attribute and text \(popup.js:2757-2763\), and count fields into innerHTML \(popup.js:2771-2809\) -&gt; WebView parses the HTML under csp:null \(desktop-tauri/src-tauri/tauri.conf.json:27\).
- Missing control: HTML escaping and quote escaping \(or textContent and attribute setters\) for history card fields.
- Impact: Arbitrary JavaScript runs in the Tauri WebView when the history drawer is rendered or synced and can use the Tauri bridge to read or submit ASIK session cookies and patient data.
- Fix: Escape all history entry fields, or construct the card elements with textContent and setAttribute, before inserting them.
- Second check: confirmed. renderHistorySidebar interpolates entry.dateStr, entry.fileName \(text and title attribute\) and count fields directly into innerHTML \(popup.js:2723-2810\); normalizeCloudSessionRow/importHistoryData do not escape, and tauri.conf.json:27 sets csp null. (`G:/My Drive/GitHub/encosiap/desktop-tauri/www/src/popup.js:2762`) Gain: Arbitrary JavaScript in the Tauri WebView \(csp null\) when the history sidebar renders or syncs; access to the Tauri bridge and stored patient/session data.. Blast radius: other-users.

### 8. RelayRouter/Gemini API key is hardcoded in the shipped client bundle

high · confidence high · second check: confirmed · `desktop-tauri/www/src/services/aiService.js:8` · unit review · F-c7329b7337

- Attacker: Any user or third party who can read the distributed desktop app bundle or the repository; they control no input but can copy the constant.
- Path: DEFAULT\_AI\_CONFIG.apiKey at desktop-tauri/www/src/services/aiService.js:8 -&gt; getAiConfig\(\) returns it whenever enco\_ai\_config is unset \(aiService.js:20-30\) -&gt; sent as the x-goog-api-key header in testAiConnection \(aiService.js:58-59\), detectExcelMappingWithAI \(aiService.js:443\) and solveAsikCaptcha \(aiService.js:540\).
- Missing control: The bearer key is provisioned in the client source instead of being kept server-side, injected per installation, or obtained through a backend proxy.
- Impact: The attacker can call RelayRouter/Gemini with the owner's key and consume the owner's quota/billing, possibly accessing other models allowed to that key.
- Fix: Rotate the key, remove it from the source, and have clients call a backend proxy or use a per-user key; also rotate the copies in src/services/aiService.js and desktop-app/www/src/services/aiService.js.
- Second check: confirmed. DEFAULT\_AI\_CONFIG.apiKey is a literal sk-yk key at desktop-tauri aiService.js:8; getAiConfig returns it as default and it is sent in the x-goog-api-key header by testAiConnection, detectExcelMappingWithAI and solveAsikCaptcha. (`G:/My Drive/GitHub/encosiap/desktop-tauri/www/src/services/aiService.js:8`) Gain: Use of the owner's RelayRouter/Gemini API key \(prefix sk-yk\) in API requests, consuming the owner's quota/billing and any models allowed to that key.. Blast radius: other-users.

### 9. Login token never sent: ckgbankot API calls identify the officer only by client-supplied petugas

high · conditional · confidence high · second check: confirmed · `desktop-tauri/www/src/services/encoSyncService.js:375` · unit review · F-3b81054b2c

- **Holds if:** The ckgbankot.web.id /api/enco/\* endpoints accept requests without verifying enco\_portal\_token and scope data by the client-supplied petugas value.
- Attacker: Any unauthenticated party able to reach the ckgbankot.web.id API endpoints
- Path: loginEnco stores the returned token as enco\_portal\_token \(encoSyncService.js:107\) but no request in the unit reads it -&gt; fetchBotQueueFromCkgbankot sends only the session's nama\_user as the petugas query parameter with no Authorization header \(encoSyncService.js:361,375-379\); syncPatientToCkgbankot, syncLogToCkgbankot and updateQueueStatusToCkgbankot likewise send petugas in the body without a credential \(encoSyncService.js:253-256,301,328,338-341,430,433-436\)
- Missing control: Sending the server-issued token as a bearer credential \(or equivalent authenticated identity\) on every /api/enco/\* request instead of relying on the client-chosen petugas value
- Impact: If the server accepts these calls without validating enco\_portal\_token, any caller can impersonate any officer: read that officer's patient queue and data, update or remove queue entries, and write forged patient/log records
- Fix: Attach Authorization: Bearer &lt;enco\_portal\_token&gt; to all /api/enco/\* fetches and have the server derive petugas from the verified token.
- Second check: confirmed. loginEnco stores data.token as enco\_portal\_token \(encoSyncService.js:107\) and no reader exists; fetchBotQueueFromCkgbankot sends only ?petugas= with no Authorization header \(361,375-379\), and sync/update calls send petugas in the body without a credential \(253-256,301,328,338-342,430,433-437\). (`G:/My Drive/GitHub/encosiap/desktop-tauri/www/src/services/encoSyncService.js:375`) Gain: Impersonate any officer named in petugas: read that officer's queue/patient data, update or remove queue entries, and write forged patient/log records.. Blast radius: other-users.

### 10. Unescaped patient fields interpolated into innerHTML \(stored XSS from Excel import, CKG Bankot queue, and history logs\)

high · confidence high · second check: confirmed · `desktop-tauri/www/src/tabs/daftar-layani.js:380` · unit review · F-2e950dadec

- Attacker: A party who supplies the imported Excel file or the CKG Bankot queue response \(or a writer of a synced history log\), controlling fields such as nama, sekolah, kelas, \_errorMsg, \_progressMsg, ticketNumber, and history entry.fileName/id.
- Path: Excel: fileInput change \(daftar-layani.js:788\) -&gt; XLSX.utils.sheet\_to\_json \(797\) -&gt; row mapping copies raw cells and applies only sanitizeName to nama \(856-904, sanitizeName at aiService.js:248 only strips titles and does not HTML-escape\) -&gt; patients \(911\) -&gt; renderList \(522-527\) -&gt; renderRowInner innerHTML \(380, 375, 332, 338, 383\). CKG Bankot: response spread in res.data.map \(723-728\) -&gt; renderList. History: entry.data spread in resumeFromLog \(652-659\) -&gt; renderList \(666\). renderRowInner output is assigned with innerHTML at 497, 522-527, 1099 and 1122; renderHistoryDrawer also injects entry.fileName and entry.id with innerHTML at 599-603.
- Missing control: No HTML escaping of patient or log fields before innerHTML interpolation; sanitizeName only normalizes honorifics and whitespace, and fields other than nama are used raw.
- Impact: Script from imported or synced data runs in the Tauri webview origin \(tauri.conf.json sets csp to null\), giving access to the app DOM, stored patient data, tokens, and Tauri bridge commands available to the page.
- Fix: Escape HTML in renderRowInner and renderHistoryDrawer \(e.g. escape &amp;, &lt;, &gt;, ", '\) or build those nodes with textContent instead of innerHTML.
- Second check: confirmed. daftar-layani.js applies sanitizeName only to nama \(no HTML escaping\) and interpolates p.nama/nik/ticketNumber/sekolah/kelas/\_errorMsg/\_progressMsg into innerHTML at 380/383/375/332/338, while renderHistoryDrawer injects entry.fileName/id at 599-603; tauri.conf.json:27 sets csp null. (`G:/My Drive/GitHub/encosiap/desktop-tauri/www/src/tabs/daftar-layani.js:380`) Gain: Arbitrary JavaScript in the Tauri WebView \(csp null\) when rows or history render; access to the app DOM, stored patient data/tokens and Tauri bridge commands.. Blast radius: other-users.

### 11. Unescaped session fileName/id inserted into session-history innerHTML

high · confidence high · second check: confirmed · `desktop-tauri/www/src/tabs/pelayanan-instan.js:538` · unit review · F-a897db648f

- Attacker: A cloud session-history API response or another writer of the local/cloud session list that supplies a crafted fileName/id \(or an uploaded Excel file whose name is stored as fileName\).
- Path: fileName is stored from file.name at pelayanan-instan.js:413 or customName at 2478-2489; history is read from local cache at 663 and from the cloud API response via getHistory at 779; buildSessionHistoryHtml interpolates item.id and item.fileName raw into \`&lt;option value="${item.id}"&gt;\` and option text at 538, and into title="${fileName}" and div text at 567; the string is assigned to slot.innerHTML/containerEl.innerHTML at 784 and 665; Tauri csp is null \(tauri.conf.json:27\), so injected markup/event handlers execute.
- Missing control: No HTML escaping of session metadata \(fileName, id, dateStr\) before insertion into innerHTML/attribute values.
- Impact: Script executes in the desktop app webview with access to chrome.storage, Tauri invoke commands and ASIK cookies, allowing exfiltration of sessions and local files.
- Fix: HTML-escape fileName/id or render the session card using DOM APIs with textContent and element.value.
- Second check: confirmed. buildSessionHistoryHtml interpolates item.id, item.fileName and item.dateStr raw into option, title and div HTML, the result is assigned to slot.innerHTML and containerEl.innerHTML, normalizeCloudSessionRow adds no escaping and Tauri csp is null. (`G:/My Drive/GitHub/encosiap/desktop-tauri/www/src/tabs/pelayanan-instan.js:538`) Gain: Script execution in the Tauri webview, which has csp null and exposes chrome.storage and Tauri commands, through unescaped id/fileName/dateStr in option, title and div HTML.. Blast radius: other-users.

### 12. Unescaped patient record fields inserted into innerHTML in renderPatientList

high · confidence high · second check: confirmed · `desktop-tauri/www/src/tabs/pelayanan-instan.js:1787` · unit review · F-8a3250b48a

- Attacker: The remote data source whose records the desktop client displays: a CKG Bankot queue API response, an ASIK live-scan API response, or an uploaded Excel workbook's row values.
- Path: Remote/Excel data becomes records: fetchBotQueueFromCkgbankot response mapped at pelayanan-instan.js:1148-1163 \(rendered at 1167\), Excel rows parsed at 281-303 \(rendered at 406\), ASIK scan items mapped at 1078-1096 \(rendered at 1100\), or cloud session data loaded at 494-503 \(rendered at 513\); then renderPatientList interpolates item.nama raw into innerHTML at 1787, plus rawStatus at 1790, nik/nomorTiket/sourceTab at 1770, \_progressMsg/\_errorMsg at 1778/1780, nama into aria-label at 1792, and sekolah/kelas into option value/text at 1814/1821; Tauri window has csp: null \(desktop-tauri/src-tauri/tauri.conf.json:27\), so an injected \`&lt;img src=x onerror=...&gt;\` executes and reaches window.\_\_TAURI\_\_.
- Missing control: No HTML escaping/encoding of record fields before insertion into template literals assigned to containerEl.innerHTML; sanitizeName only strips honorific titles \(aiService.js:248\) and not markup.
- Impact: Script runs in the desktop app webview; it can read chrome.storage session/token and patient data, read/set ASIK cookies through the Tauri shim, invoke enco\_save\_file/enco\_http\_request/enco\_open\_external, and exfiltrate or alter local data.
- Fix: Escape all interpolated record fields \(or build DOM nodes with textContent/value\) before innerHTML insertion, including attribute values, option labels, status labels and error/progress messages.
- Second check: confirmed. renderPatientList interpolates item.nama, nik, nomorTiket, sourceTab, \_progressMsg, \_errorMsg, sekolah and kelas raw into innerHTML; sanitizeName only strips honorific titles and does not escape markup, and Tauri csp is null. (`G:/My Drive/GitHub/encosiap/desktop-tauri/www/src/tabs/pelayanan-instan.js:1787`) Gain: HTML/event-handler injection in the Tauri webview through raw item.nama and other fields in renderPatientList.innerHTML, reaching chrome.storage, cookies and Tauri commands.. Blast radius: other-users.

### 13. Unescaped Excel/cloud/session values inserted via innerHTML \(DOM XSS\)

high · confidence high · second check: confirmed · `desktop-tauri/www/src/tabs/pelayanan.js:684` · unit review · F-2920854319

- Attacker: A party supplying an Excel workbook, or the remote CKG Bankot/ASIK data source, controlling patient names/metadata and session file names.
- Path: Excel cell or cloud-queue field -&gt; sanitizeName only strips honorifics and does not escape HTML \(desktop-tauri/www/src/services/aiService.js:248-264\) -&gt; excelPatients \(pelayanan.js:762-780,849\) -&gt; applyPatientRecordToForm writes matched.nama into noticeBanner.innerHTML \(pelayanan.js:684; same at 1261 and active-page name at 1569; updateExcelStatusUI line 152 and older-session picker line 223 also interpolate unescaped p.nama/p.kelas/p.sekolah/s.fileName/s.dateStr\) -&gt; injected HTML/event handler executes in the Tauri webview, which has csp:null \(desktop-tauri/src-tauri/tauri.conf.json:27\).
- Missing control: HTML-escape every untrusted value or build DOM nodes with textContent before insertion into innerHTML; sanitizeName does not escape HTML.
- Impact: Attacker-controlled script runs in the privileged desktop app origin with global Tauri IPC and no CSP, allowing theft of patient/session data and invocation of exposed Tauri commands.
- Fix: Replace innerHTML interpolation at lines 152, 223, 684, 1261 and 1569 with textContent/DOM construction or a proper HTML-escape function applied to all fields and metadata.
- Second check: confirmed. sanitizeName only removes honorific titles, and pelayanan.js interpolates matched.nama into noticeBanner.innerHTML at lines 684 and 1261 and p.nama, p.kelas, p.sekolah, s.fileName and s.total raw into further innerHTML strings at lines 152, 223 and 1569; Tauri csp is null. (`G:/My Drive/GitHub/encosiap/desktop-tauri/www/src/tabs/pelayanan.js:684`) Gain: HTML/event-handler execution in the Tauri webview through unescaped values inserted into noticeBanner.innerHTML and other innerHTML templates.. Blast radius: other-users.

### 14. Stored DOM XSS via unescaped session total in older-sessions option list

high · conditional · confidence high · second check: confirmed · `desktop-tauri/www/src/tabs/pendaftaran.js:170` · unit review · F-3c4dfc7aea

- **Holds if:** An older session entry in the cloud list has a non-numeric string total \(the client sends no auth header when posting sessions to /api/enco/sessions, historyService.js:177-185\).
- Attacker: The ckgbankot cloud session store \(or any party able to create a session row for the victim's petugas name\) controlling the session list fields returned by /api/enco/sessions.
- Path: Cloud session list from /api/enco/sessions?petugas=...&amp;menu=pendaftaran \(historyService.js:255-304, getHistory\) -&gt; row returned unvalidated in getHistory\('pendaftaran'\) \(pendaftaran.js:132\) -&gt; currentCategorySessions \(pendaftaran.js:133-134\) -&gt; selectOlderSessionsEl.innerHTML mapping \(pendaftaran.js:166-171\) -&gt; item.total read without escaping into tot \(pendaftaran.js:169\) and interpolated into the option HTML string \(pendaftaran.js:170\).
- Missing control: item.id, fileName and dateStr are wrapped in escapeHtml\(\) \(pendaftaran.js:170\), but item.total is not; the value is inserted into an innerHTML string, where a string such as '&lt;/option&gt;&lt;img src=x onerror=...&gt;' or '&lt;/option&gt;&lt;option onmouseover=...&gt;' can create an element with an event handler.
- Impact: Script runs in the Tauri webview origin \(CSP is null in tauri.conf.json:26-28 and withGlobalTauri is true at line 10\), so it can read chrome.storage.local data such as patient history and the enco\_user\_session/enco\_portal\_token records, send extension messages and call available Tauri commands.
- Fix: Escape the value before insertion, e.g. \`${escapeHtml\(tot\)}\`, or build the &lt;option&gt; elements with document.createElement and set textContent for the label.
- Second check: confirmed. escapeHtml wraps item.id, file and timeStr, but item.total is interpolated raw into the option innerHTML at line 170, where an HTML string total can close the option and add markup. (`G:/My Drive/GitHub/encosiap/desktop-tauri/www/src/tabs/pendaftaran.js:170`) Gain: Stored HTML/script injection in the Tauri webview through unescaped item.total in the older-sessions option HTML.. Blast radius: other-users.

### 15. Unescaped API patient fields rendered with innerHTML in Tatalaksana Lanjutan

high · confidence high · second check: confirmed · `desktop-tauri/www/src/tabs/tatalaksana-lanjutan.js:392` · unit review · F-dff2536c34

- Attacker: The remote ASIK/Kemkes API server, or any party able to set patient fullname, NIK, ticket, or API/form text returned by it, controls fields such as p.nama, p.nik, p.nomorTiket, \_progressMsg and \_errorMsg.
- Path: pelayananApi.js:1272 returns pInfo.fullname, pInfo.nik and item.ticket\_number without HTML escaping -&gt; background.js:2578 returns the same patient objects for SCAN\_ASIK\_LIVE\_API -&gt; tatalaksana-lanjutan.js:594-599 copies them into \`patients\` -&gt; tatalaksana-lanjutan.js:381 builds \`subMsg\` from \`\_errorMsg\`, \`\_progressMsg\`, \`attendDate\` and \`nomorTiket\` -&gt; tatalaksana-lanjutan.js:392-393 interpolates \`${p.nama}\`, \`${p.nik}\` and \`${subMsg}\` into an HTML string -&gt; tatalaksana-lanjutan.js:366 assigns it to \`patientListUl.innerHTML\`; the payload also persists via saveState \(line 603/218\) and is re-rendered from storage \(line 757-789\).
- Missing control: No HTML escaping of patient fields or progress/error messages before interpolation into innerHTML; the sibling scan-hasil.js escapes the same API fields with escHtml \(lines 232-240\).
- Impact: An attacker-controlled patient record executes script in the privileged app origin, where it can read locally stored session/API credentials and patient data and act as the logged-in operator; in the Tauri build there is no CSP in www/index.html to constrain it.
- Fix: HTML-escape every interpolated API-derived value \(name, nik, subMsg, badgeTxt, rowPct is already numeric\) before assigning to innerHTML, or build the list items with textContent.
- Second check: confirmed. pelayananApi.js maps pInfo.fullname, pInfo.nik and item.ticket\_number raw, background returns them, and renderList writes p.nama, p.nik and subMsg into patientListUl.innerHTML without escaping; Tauri has csp null. (`G:/My Drive/GitHub/encosiap/desktop-tauri/www/src/tabs/tatalaksana-lanjutan.js:392`) Gain: Script execution in the Tauri webview with csp null, letting injected code read stored credentials/patient data and act as the operator.. Blast radius: other-users.

### 16. Release signing keystore password has a hardcoded fallback in build-apk.mjs

high · confidence medium · second check: unclear · `android-app/scripts/build-apk.mjs:306` · unit review · F-5d865630c0

- Attacker: Anyone who can read the repository, such as a contributor or a reader of the source checkout, together with the committed release keystore.
- Path: build-apk.mjs:306-307 uses the literal default when ENCO\_STORE\_PASS/ENCO\_KEY\_PASS are unset; build-apk.mjs:309-327 creates the keystore with that password at build-apk.mjs:304's committed path android-app/keystore/enco-release.jks, and build-apk.mjs:340-343 writes the credential into the release signingConfig. The inferred step is that the committed keystore was created or is used with this default.
- Missing control: The release password has a non-secret literal fallback, and the keystore is stored in the repository; the build does not fail when the secret environment variables are absent.
- Impact: An attacker with the release key can sign malicious APKs that carry the official package name and signature, which existing installations accept as legitimate updates once delivered.
- Fix: Require ENCO\_STORE\_PASS and ENCO\_KEY\_PASS from secret storage and fail when they are unset, rotate the signing key, and keep the keystore out of the repository.
- Second check: unclear. The script's literal fallback password and the committed keystore are verified \(and no repository file sets ENCO\_STORE\_PASS\), but whether the binary enco-release.jks actually uses that password is an inferred step that cannot be read from the text files. (`G:/My Drive/GitHub/encosiap/android-app/scripts/build-apk.mjs:306`) Gain: If the committed keystore uses the public fallback password, the attacker can sign malicious APKs with the release key and package identity, which existing installations accept as legitimate updates.. Blast radius: other-users.

### 17. Cloud history fileName and id interpolated unescaped into history drawer innerHTML

high · conditional · confidence medium · second check: confirmed · `desktop-app/www/src/tabs/daftar-layani.js:599` · unit review · F-3bff613e8c

- **Holds if:** The cloud session API can return a fileName or id containing attacker markup for the victim petugas.
- Attacker: A remote party controlling a cloud history session row returned by ckgbankot.web.id or enco.web.id \(the server response, or another party able to write a session for this petugas\), controlling entry.fileName and entry.id.
- Path: Clicking the Log button calls renderHistoryDrawer \(daftar-layani.js:623-629\) -&gt; getHistory/syncCloudR2History fetch /api/enco/sessions or /api/saas/sessions \(desktop-app/www/src/services/historyService.js:396-404, 255-260\) -&gt; normalizeCloudSessionRow preserves the server fileName and id \(historyService.js:116-122\) -&gt; renderHistoryDrawer interpolates entry.id into data-log-id attributes and entry.fileName into the HTML text without escaping \(daftar-layani.js:597,599,603-604\) -&gt; historyListUl.innerHTML \(daftar-layani.js:590\).
- Missing control: Cloud-supplied entry.fileName and entry.id are inserted into HTML text and attributes without escaping.
- Impact: Attacker script executes in the Electron renderer \(app:​//enco, no CSP\) with preload access to cookie and HTTP IPC APIs, exposing ASIK cookies, session tokens, the AI API key and patient history; it can also alter data-log-id to influence resume/delete actions.
- Fix: Escape entry.id and entry.fileName, or create the history item nodes and assign fileName via textContent and id via dataset.
- Second check: confirmed. renderHistoryDrawer inserts entry.id raw into data-log-id attributes and entry.fileName raw into the innerHTML text assigned to historyListUl.innerHTML; normalizeCloudSessionRow does not escape them and the Electron app:​//enco page has no CSP. (`G:/My Drive/GitHub/encosiap/desktop-app/www/src/tabs/daftar-layani.js:599`) Gain: Script execution in the Electron renderer at app:​//enco \(no CSP\) with preload IPC access to cookies and HTTP, exposing ASIK cookies/session tokens and allowing data-log-id tampering.. Blast radius: other-users.

### 18. Unescaped ASIK patient fields are interpolated into innerHTML in the Tatalaksana Lanjutan list

high · confidence medium · second check: confirmed · `desktop-app/www/src/tabs/tatalaksana-lanjutan.js:392` · unit review · F-d77e3bcd9a

- Attacker: A remote party that controls patient fields returned by the ASIK/Kemkes scan API \(nama, nik, nomorTiket\) or text echoed in TATALAKSANA\_PROGRESS messages \(\_progressMsg, \_errorMsg\).
- Path: API fullname -&gt; pelayananApi.js:1164 \(nama: String\(pInfo.fullname \|\| ''\).trim\(\), no HTML escaping\) -&gt; background.js:2578 SCAN\_ASIK\_LIVE\_API returns patients -&gt; tatalaksana-lanjutan.js:594-599 assigns patients -&gt; renderList at tatalaksana-lanjutan.js:366-393 builds innerHTML with unescaped p.nama, p.nik and subMsg \(p.\_errorMsg/\_progressMsg/nomorTiket\) -&gt; executes as HTML; the Tauri webview gets the same synced code \(desktop-tauri/www/src/tabs/tatalaksana-lanjutan.js:392\) with csp:null at desktop-tauri/src-tauri/tauri.conf.json:27, so injected inline handlers run \(inferred step: the Tauri bundle uses the same staged source and exposes window.\_\_TAURI\_\_ with callable custom commands\).
- Missing control: HTML-escaping of the untrusted patient and progress fields before insertion into innerHTML \(sibling scan-hasil.js:11-17,232-240 has escHtml\), or building the rows with textContent.
- Impact: Arbitrary HTML/script injection in the popup list; in the Chrome extension inline script is limited by script-src 'self' \(desktop-app/www/manifest.json:26\), but in Tauri csp:null lets script run in a webview that exposes Tauri commands such as enco\_cookies\_get\_all and enco\_http\_request, allowing session-cookie theft and authenticated requests.
- Fix: Escape p.nama, p.nik, nomorTiket, formatIsoToDmy\(p.attendDate\), p.\_errorMsg, p.\_progressMsg and p.\_formStep with an escHtml helper before inserting them, or render the row cells using textContent.
- Second check: confirmed. The desktop-app copy of tatalaksana-lanjutan.js is identical and writes p.nama, p.nik and subMsg into patientListUl.innerHTML raw; desktop-app is an Electron app whose page has no CSP, and the same file is staged into Tauri with csp null. (`G:/My Drive/GitHub/encosiap/desktop-app/www/src/tabs/tatalaksana-lanjutan.js:392`) Gain: HTML/script execution in the desktop-app renderer \(Electron app:​//enco has no CSP, and the same code is staged into Tauri with csp null\), with access to local data and exposed IPC/Tauri commands.. Blast radius: other-users.

### 19. ckgbankot cloud session sync authenticates only with the petugas name, no secret credential

high (reported medium) · conditional · confidence medium · second check: confirmed · `desktop-tauri/www/src/services/historyService.js:98` · unit review · F-bc8bfba424

- **Holds if:** The ckgbankot API authorizes requests using only the petugas value supplied in the query/body and verifies no session cookie, token, or other credential.
- Attacker: Any remote caller of the ckgbankot API who knows or guesses a petugas name, or a local user who sets enco\_user\_session.nama\_user to another petugas.
- Path: getAuthSessionContext returns token: null for ckgbankot mode \(desktop-tauri/www/src/services/historyService.js:98\) and derives the identity from enco\_user\_session.nama\_user \(:91\) -&gt; list, detail, create and delete requests send only petugas/menu/id, with no Authorization header \(:177-185, :204, :257, :346, :398\) -&gt; if the server matches sessions by that petugas value, the attacker can read, overwrite and delete another petugas' patient history; changing the local session name makes this client do the same.
- Missing control: An authenticated credential \(server-issued token/session\) on ckgbankot-mode requests, with the server deriving the petugas from it, instead of trusting the client-supplied petugas name.
- Impact: Cross-principal read, write and deletion of petugas session history containing patient log snapshots \(names, NIK, tickets\) across all petugas using ckgbankot mode.
- Fix: Send a server-verified session token \(or signed user id\) on every ckgbankot /api/enco/sessions request and ignore or validate the client-supplied petugas parameter against it.
- Second check: confirmed. getAuthSessionContext returns token: null for ckgbankot mode and takes the identity from enco\_user\_session.nama\_user \(historyService.js:91-99\), and list/detail/create/delete send only petugas/menu/id with no Authorization header \(177-185, 204, 257, 346, 398\). (`desktop-tauri/www/src/services/historyService.js:98`) Gain: If the server trusts that name, a caller can read, overwrite and delete another petugas' session history, including patient log snapshots \(names, NIK, tickets\).. Blast radius: other-users.

### 20. Cloud report sessions are fetched with only an officer name and menu, no credential

high · conditional · confidence medium · second check: confirmed · `desktop-tauri/www/src/services/reportService.js:332` · unit review · F-786df3442d

- **Holds if:** The ckgbankot /api/enco/sessions and /api/enco/sessions/detail endpoints authorize reads only by the petugas and menu query parameters and return session data to an unauthenticated caller.
- Attacker: Any remote party able to call the ckgbankot API; it controls only the petugas/menu query values it chooses to send
- Path: petugas name read from enco\_user\_session at reportService.js:325-326 -&gt; GET /api/enco/sessions?petugas=...&amp;menu=... with no token or auth header at reportService.js:332 -&gt; session ids from listData.data accepted at reportService.js:335-343 -&gt; detail GET with id/petugas/menu and no credential at reportService.js:357 -&gt; detailData.session.data used as patient list at reportService.js:361-370 -&gt; patient names, NIK and screening details returned at reportService.js:420 and :265-289
- Missing control: The two cloud fetches send no authenticated principal \(no session token, cookie or signed identifier\); the only selector is the caller-supplied petugas name, and the response success flag is trusted without verifying who is logged in.
- Impact: If the server accepts the officer name as the selector, an unauthenticated caller can read other officers' cloud report sessions, including patient names, NIK and screening/error details.
- Fix: Send the authenticated session credential \(token or cookie\) with both cloud fetches and have the server scope sessions to that principal instead of the petugas query string.
- Second check: confirmed. reportService sends both GET requests without any auth header or cookie and uses only the locally stored petugas name and menu in the query, so if the server treats those parameters as the authorization selector any unauthenticated caller can read another officer's sessions. (`G:/My Drive/GitHub/encosiap/desktop-tauri/www/src/services/reportService.js:332`) Gain: Read access to another officer's cloud report sessions, including patient names, NIK and screening/error details, by supplying that officer's name and a menu.. Blast radius: other-users.

### 21. Cookie Domain attribute from any server response is trusted without host validation

medium · confidence high · second check: confirmed · `desktop-app/main.js:162` · unit review · F-c42ddfec5b

- Attacker: Any remote HTTPS server whose response the desktop app fetches \(ASIK, form.kemkes.go.id, third-party endpoints, or a redirect target\), controlling Set-Cookie headers.
- Path: Set-Cookie response -&gt; captureSetCookies called for every response at desktop-app/main.js:253 -&gt; Domain attribute copied unchanged at desktop-app/main.js:162 -&gt; setCookieEntry stores the cookie under the attacker-chosen host at desktop-app/main.js:120-134 -&gt; getCookiesForUrl/buildCookieHeader at desktop-app/main.js:95-117 includes it in the Cookie header of later requests to the matching host \(for example sehatindonesiaku.kemkes.go.id\) at desktop-app/main.js:227-230.
- Missing control: The Domain attribute is not checked to equal the response host or a dot-boundary parent of it, and Secure, Path and expiry scope are not enforced when cookies are stored or sent \(getCookiesForUrl ignores secure and path\).
- Impact: A server that is not the target origin can plant or overwrite cookies sent to ASIK or form.kemkes.go.id \(logout or denial of service, and session fixation where the server accepts a planted session value\), and Secure or path-scoped cookies are sent more broadly than intended.
- Fix: In captureSetCookies reject a Domain attribute unless defaultHost equals domain or ends with '.' + domain, reject public suffixes, and filter cookies by secure, path and expiry in getCookiesForUrl.
- Second check: confirmed. captureSetCookies copies the Domain attribute without checking it against the response host, setCookieEntry stores it under that arbitrary host, and getCookiesForUrl/buildCookieHeader later include it for matching hosts while ignoring Secure and Path \(expiry is checked\). (`G:/My Drive/GitHub/encosiap/desktop-app/main.js:162`) Gain: Cookie injection or overwriting for arbitrary hosts such as sehatindonesiaku.kemkes.go.id or form.kemkes.go.id, plus sending cookies without Secure/Path scoping \(logout/DoS, possible session fixation or overbroad cookie exposure\).. Blast radius: other-users.

### 22. Android update modal injects remote manifest versionName into innerHTML

medium · confidence high · second check: confirmed · `desktop-app/www/src/popup.js:148` · unit review · F-02b55df7a2

- Attacker: The party controlling the update manifest response at https:​//apk.enco.web.id/apk/latest.json \(server compromise or response alteration\) that sets versionName/version.
- Path: checkAndroidR2Update \(popup.js:341-393\) fetches the manifest via encoNative.fetchUpdateManifest \(line 357\) or fetch \(line 363\), parses JSON and sets remoteName = String\(remote?.versionName \|\| remote?.version\) \(line 372\); showAndroidR2UpdateModal embeds it in header.innerHTML at line 148 as \`v${localName} &amp;rarr; v${remoteName}\`.
- Missing control: Escaping remoteName or rendering it with textContent instead of interpolating it into innerHTML.
- Impact: Remote HTML/script injection in the Android WebView popup as soon as an update notice is shown \(e.g. &lt;img onerror=...&gt;\), executing with access to stored app data and the Capacitor EncoNative plugin even if the attacker cannot sign an installable APK.
- Fix: Replace the version line in header.innerHTML with a text node or escape remoteName \(and localName\) before interpolation.
- Second check: confirmed. remoteName from the manifest is interpolated into header.innerHTML at popup.js:148 without escaping; the Android WebView has no CSP that would block an inline handler, and the sha256 check covers only the APK, not this modal. (`desktop-app/www/src/popup.js:148`) Gain: HTML/script injection in the Android WebView popup without any install prompt, with access to stored app data and the Capacitor plugins.. Blast radius: other-users.

### 23. Plaintext passwords of all officers cached in chrome.storage.local

medium · conditional · confidence high · second check: confirmed · `desktop-app/www/src/services/encoSyncService.js:55` · unit review · F-a87096dc08

- **Holds if:** If another local principal or page script can read the desktop app's chrome.storage.local.
- Attacker: A local user or script with access to the desktop app's extension local storage \(chrome.storage.local\).
- Path: fetchEncoUsers receives /api/users response data at desktop-app/www/src/services/encoSyncService.js:44 and stores the whole raw list as enco\_users\_raw at :53-56; loginEnco reads targetUser.password in clear from that object at :161 and compares it at :166.
- Missing control: Only the needed non-secret fields are not projected before caching; the password field is stored verbatim instead of being omitted or hashed.
- Impact: Every officer's plaintext password, including administrator accounts, can be read from local storage and reused against the server or reused passwords.
- Fix: Cache only profile fields or a salted hash, or keep only a short-lived server-issued session token, never the raw password list.
- Second check: confirmed. enco\_users\_raw stores the full /api/users rows including password \(encoSyncService.js:53-56\) and loginEnco compares that plaintext password at :161-166, while logoutEnco removes only the session \(:196-198\). (`desktop-app/www/src/services/encoSyncService.js:55`) Gain: The plaintext passwords of every officer, including administrators, reusable against the server and surviving logout.. Blast radius: other-users.

### 24. Cloud sync timer resolves auth session after account switch, posting old account's session under new account

medium · confidence high · second check: confirmed · `desktop-app/www/src/services/historyService.js:153` · unit review · F-804c8cf0a8

- Attacker: A second petugas or ENCO Web tenant that signs in on the same extension profile within the 2.5 s debounce window after the previous account's log update.
- Path: addLogEntry/updateLogEntry schedules scheduleCloudR2Sync with the old sessionObj \(historyService.js:497,545\) -&gt; setTimeout waits 2.5 s \(historyService.js:150\) -&gt; callback calls getAuthSessionContext at fire time \(historyService.js:153\) -&gt; POST sends old sessionObj with new ctx.token or ctx.petugas \(historyService.js:155-185\).
- Missing control: The auth context is not captured when the sync is scheduled, and pending sync timers are not cancelled or re-checked when enco\_user\_session or enco\_web\_session changes.
- Impact: The previous principal's whole session including its patient data array is stored in the next account's cloud history, leaking one account's patient data to another and misattributing its log.
- Fix: Capture ctx \(mode, storageKey, petugas, token\) in scheduleCloudR2Sync before the timeout, or cancel all pending sync timers on session change and verify the account is unchanged before POST.
- Second check: confirmed. scheduleCloudR2Sync captures sessionObj when scheduled \(historyService.js:144,497,545\) but resolves getAuthSessionContext at fire time \(:150-153\) and posts sessionObj with the new token/petugas \(:155-185\); logout does not cancel the timers. (`desktop-app/www/src/services/historyService.js:153`) Gain: The previous principal's log entry, including its patient data snapshot, is written into the new account's cloud history and misattributed.. Blast radius: other-users.

### 25. Set-Cookie Domain attribute from any response is trusted and can overwrite another origin's cookies in the shared jar

medium · confidence high · second check: confirmed · `desktop-tauri/src-tauri/src/main.rs:209` · unit review · F-4cf687797a

- Attacker: Any remote HTTP\(S\) host whose response the app fetches through its Rust bridge \(e.g. enco.web.id, ckgbankot.web.id, api.ipify.org, the user-configured AI apiUrl, or a redirect target\), controlling the Set-Cookie response header.
- Path: JS fetch of any URL \(desktop-tauri/web-bridge/desktop-shim.js:601\) -&gt; invoke enco\_http\_request -&gt; main.rs:425 capture\_set\_cookies\(&amp;current\_url, &amp;set\_cookies\) -&gt; main.rs:209 takes the Domain attribute verbatim \(only trims a leading dot\) -&gt; main.rs:241-251 set\_cookie\_entry -&gt; main.rs:137-152 inserts/replaces the entry under that arbitrary host key -&gt; later request to ASIK main.rs:87-105 get\_cookies\_for\_url matches by suffix and main.rs:107-113 build\_cookie\_header sends the attacker's value alongside/in place of the real ASIK cookie.
- Missing control: The Domain attribute is not checked to be a domain-match of the request URL host \(and the jar match at main.rs:97 ignores Path and Secure\), so a response from host A can write or delete a cookie stored under host B, including a parent domain such as kemkes.go.id.
- Impact: A contacted server can overwrite or delete the ASIK session cookie \(same name\) or plant cookies sent to every ASIK request \(session fixation, forced logout, poisoned requests\); cookies flagged Secure are also sent over plain http because the scheme is never checked.
- Fix: Accept a Domain attribute only when it equals the request host or the request host ends with '.'+domain \(reject bare/TLD domains\), otherwise fall back to the request host; also store and enforce Path and Secure when matching in get\_cookies\_for\_url.
- Second check: confirmed. capture\_set\_cookies takes the Domain attribute verbatim \(main.rs:208-209\), set\_cookie\_entry keys the jar by it \(:127-130,137-152\), and get\_cookies\_for\_url sends any suffix-matched cookie \(:95-104\) without checking scheme or path. (`desktop-tauri/src-tauri/src/main.rs:209`) Gain: It can write or delete cookies in the shared jar for any other host, including sehatindonesiaku.kemkes.go.id, and those cookies are sent on ASIK requests.. Blast radius: other-users.

### 26. Tauri webview is configured with no Content Security Policy \(csp: null\)

medium · confidence high · second check: confirmed · `desktop-tauri/src-tauri/tauri.conf.json:27` · unit review · F-93f0c4dfbd

- Attacker: A remote party whose data reaches an HTML sink in the staged www pages \(for example the ASIK patient fields rendered by desktop-tauri/www/src/tabs/tatalaksana-lanjutan.js:392\).
- Path: remote patient field -&gt; desktop-tauri/www/src/tabs/tatalaksana-lanjutan.js:392 innerHTML -&gt; webview loads with app.security.csp = null \(tauri.conf.json:27\) -&gt; any injected &lt;script&gt; or inline event handler executes; withGlobalTauri is also true \(tauri.conf.json:10\).
- Missing control: A restrictive Content Security Policy in app.security.csp that blocks inline script and event handlers.
- Impact: Every HTML-injection defect in the desktop-tauri webview becomes script execution in the native app context; the Chrome-extension copy at least blocks inline event handlers through its manifest CSP.
- Fix: Set a restrictive app.security.csp \(for example default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' https:\) and adjust or remove the inline stylesheet onload handler injected by sync-web.mjs.
- Second check: confirmed. app.security.csp is null \(tauri.conf.json:27\) and withGlobalTauri is true \(:10\), so an inline event handler from the innerHTML at tatalaksana-lanjutan.js:392 runs and can call the invoke\_handler commands \(main.rs:1165-1180\). (`desktop-tauri/src-tauri/tauri.conf.json:27`) Gain: The injected HTML becomes script execution in the Tauri webview, which exposes the custom commands \(cookie read/write, HTTP with cookies, file save\) to any script in the page.. Blast radius: other-users.

### 27. Patient record values interpolated into CDP Runtime.evaluate JavaScript without escaping

medium · confidence high · second check: confirmed · `desktop-tauri/www/src/pelayananInstanAutomation.js:403` · unit review · F-0a6a29dcb8

- Attacker: The party who supplies patient or spreadsheet fields \(notably sekolah and kelas, and caller-supplied nik/hari\) that the operator's CKG automation consumes.
- Path: row.sekolah / row.kelas from the imported spreadsheet \(e.g. tabs/pelayanan-instan.js:351-352, 1086-1087\) -&gt; runFlow options \(pelayananInstanAutomation.js:586\) -&gt; handleSekolahFiltering:537 -&gt; selectFilterValue:401; line 403 escapes only single quotes, not backslashes or newlines -&gt; value embedded into a single-quoted JS string at :421 and :484 -&gt; clickElement/evaluate -&gt; Runtime.evaluate expression at :28-29 runs in the ASIK page MAIN world. Input such as x\\';fetch\(...\)// breaks out because \\' becomes \\\\'. The same direct interpolation without any escaping exists for nik at :713/:715 and hari at :906.
- Missing control: Proper JavaScript string encoding \(for example JSON.stringify, including line-separator escaping\) of every value placed into the evaluated expression source, instead of manual quote replacement or raw interpolation.
- Impact: Attacker-controlled JavaScript executes in the authenticated ASIK page origin \(sehatindonesiaku.kemkes.go.id\) during the health worker's flow; it can read or alter patient data in the DOM, make authenticated ASIK requests, and modify the page-world hooks the extension uses.
- Fix: Serialize every interpolated value with JSON.stringify\(...\) \(or pass values as Runtime.callFunctionOn arguments\) at :421, :484, :524, :713, :715 and :906, and replace the single-quote-only escaping at :403.
- Second check: confirmed. selectFilterValue escapes only single quotes \(pelayananInstanAutomation.js:403\), so a value with a backslash before a quote or a newline breaks out of the single-quoted string at :421/:484 passed to Runtime.evaluate \(:28-29\); nik \(:713\) and hari \(:906\) are interpolated with no escaping at all. (`desktop-tauri/www/src/pelayananInstanAutomation.js:403`) Gain: Arbitrary JavaScript execution in the authenticated ASIK page MAIN world during the worker's flow, instead of being confined to string data.. Blast radius: other-users.

### 28. All officers' plaintext passwords cached in chrome.storage.local

medium · confidence high · second check: confirmed · `desktop-tauri/www/src/services/encoSyncService.js:55` · unit review · F-3469485fa9

- Attacker: Another local user, any script running in the extension origin, or a later user of the device who can read the extension's local storage
- Path: fetchEncoUsers GET /api/users \(encoSyncService.js:31-45\) -&gt; response rows carry a password field \(u.password tested at encoSyncService.js:49 and used as plaintext at encoSyncService.js:161\) -&gt; the whole data.data array is stored as enco\_users\_raw \(encoSyncService.js:53-56, also encoSyncService.js:151\) -&gt; never cleared by logoutEnco \(encoSyncService.js:197\)
- Missing control: Stripping or protecting the password field before caching \(or storing only a derived verifier\), and clearing the cache on logout
- Impact: Every officer's plaintext password is disclosed to anyone or anything that can read the desktop profile's local storage, and it survives logout and account switch
- Fix: Store only the needed non-secret fields \(or a salted hash for offline check\) instead of the raw /api/users rows, and remove enco\_users\_raw on logout.
- Second check: confirmed. The whole /api/users array including password is cached as enco\_users\_raw \(encoSyncService.js:53-56,151\) and used as plaintext at :161, while logoutEnco removes only the session \(:196-198\); with csp null, any injected script in the webview can read it. (`desktop-tauri/www/src/services/encoSyncService.js:55`) Gain: The plaintext passwords of all officers, surviving logout and account switch.. Blast radius: other-users.

### 29. Loose patient-name fallback prefills one patient's form from another patient's Excel row

medium · confidence high · second check: confirmed · `desktop-tauri/www/src/tabs/pelayanan.js:1217` · unit review · F-b540390829

- Attacker: A party supplying the Excel patient file, who controls row names and measurement values.
- Path: Excel row is parsed and stored as excelPatients \(pelayanan.js:762-780,849\) -&gt; on Ambil Data the active patient's NIK fails to match and cleanName from the active page \(pelayanan.js:1464,1575\) reaches tryPrefillFromExcel -&gt; bidirectional substring test \`excelName.includes\(cleanName\) \|\| cleanName.includes\(excelName\)\` matches a different row sharing part of the name \(pelayanan.js:1214-1218\) -&gt; matched row overwrites fieldValues and excelActivePatient \(pelayanan.js:1230-1251\) -&gt; Start sends those values under the active patient's NIK/ticket \(pelayanan.js:1787-1811\).
- Missing control: Require an exact normalized name match and, when available, agreement of NIK/DOB/ticket instead of bidirectional partial-name matching.
- Impact: A supplied workbook can cause attacker-chosen measurements to be recorded for a different patient whose name contains the attacker's row name fragment.
- Fix: Restrict the fallback to exact case/whitespace-normalized name equality \(or confirm NIK/DOB\) before applying the row.
- Second check: confirmed. The bidirectional substring test at 1214-1218 can select a different patient's row, and that row overwrites fieldValues and excelActivePatient \(1230-1251\) before Start sends them under the active patient's identity \(1787-1811\). (`desktop-tauri/www/src/tabs/pelayanan.js:1217`) Gain: A row that only shares a name fragment with the active patient is silently attached to that different patient, so chosen values are recorded under the active patient's NIK/ticket instead of the row's own identity.. Blast radius: other-users.

### 30. Kemkes URL trust checks use substring includes, allowing automation on an attacker page and disclosure of fieldRules

medium · confidence medium · second check: confirmed · `desktop-app/www/src/automation.js:1321` · unit review · F-db843f19d3

- Attacker: An attacker-controlled web page that is the active tab when the user starts automation, with a URL whose query contains the trusted substrings.
- Path: Attacker page at e.g. https:​//evil.example/?r=https:​//sehatindonesiaku.kemkes.go.id/ckg-pelayanan&amp;f=https:​//form.kemkes.go.id/ passes caller checks \(pelayananScanner.js:15,33 use includes; popup.js:1665 supplies the active tabId; background.js:1784 creates Automation\) and manifest.json:51 activeTab lets executeScript run on it; automation.js:99 injects into the page, and 189/340/1321/1626/1772 accept url.includes\(...\) as Kemkes pages, so line 1626 returns immediately without navigation; \_fillByLabels then runs in the attacker page \(2045,2390\) with this.fieldRules passed as arguments, which page script can capture by overriding Array.prototype.map/sort \(2048,2211\) or by reading values typed into fake inputs \(2319-2344\).
- Missing control: The code checks whether a substring of the whole URL equals a trusted host name instead of comparing the parsed hostname \(exact host or host suffix\) before executing scripts, waiting for navigation, storing lastMainUrl and passing data to MAIN world.
- Impact: The attacker page receives the patient fieldRules \(health answers\) and can supply fake rows, a fake form and a fake 'Kembali ke Halaman Utama' button so the extension reports forms as completed.
- Fix: Parse each URL with new URL\(url\) and require hostname === 'sehatindonesiaku.kemkes.go.id' or === 'form.kemkes.go.id' in every predicate at 189, 340, 355, 1321, 1626, 1656, 1772, 1810, and before executing scripts on the initial tab.
- Second check: confirmed. The active tab id is taken without an origin check \(popup.js:1665, pelayanan.js:1739\) and every trust check uses substring includes \(pelayananScanner.js:15,33; automation.js:189,1321,1626,1772\), so a crafted URL passes and \_fillByLabels receives fieldRules in the MAIN world. (`desktop-app/www/src/automation.js:1321`) Gain: The extension injects into the attacker page and passes the patient's fieldRules \(health answers\) to it, and accepts the page's fake form and fake back button as a completed Kemkes form, so the page captures health data and can fake completion.. Blast radius: other-users.

### 31. Unmatched visit search silently falls back to the first patient row

medium · confidence medium · second check: confirmed · `desktop-app/www/src/pelayananApi.js:654` · unit review · F-abc1097f26

- Attacker: An ASIK list-kunjungan response that returns rows not matching the requested ticket/NIK, or operator-supplied patient data whose ticket/NIK does not exactly match the returned row.
- Path: patient ticket/NIK \(runPelayananApi options/patient, desktop-app/www/src/pelayananApi.js:737-745\) -&gt; resolveRegId sends list-kunjungan queries \(:626, :633, :641, :644\) -&gt; rows.find exact ticket/NIK comparison \(:649-653\) returns no match -&gt; \`\|\| rows\[0\]\` selects the first unrelated row \(:654\) -&gt; its reg\_id is used for detail-screening, set-status layanan-mulai/selesai, form-submit and sent-report \(:748, :787, :958, :1021, :1045\).
- Missing control: A required exact match on ticket\_number or patient NIK before accepting a reg\_id; the fallback accepts rows\[0\] when none match.
- Impact: Another patient's visit in the same faskes is marked started/finished and receives this patient's screening answers, corrupting that patient's medical record.
- Fix: Remove \`\|\| rows\[0\]\` so resolveRegId throws when no row matches the supplied ticketNumber or nik \(only use rows\[0\] when neither identifier was supplied and the result set was explicitly requested that way\).
- Second check: confirmed. The match expression ends with \`\|\| rows\[0\]\` at line 654 and its reg\_id is then used for detail-screening, set-status, form-submit and sent-report \(748, 787, 1021, 1045\). (`desktop-app/www/src/pelayananApi.js:654`) Gain: The app silently acts on rows\[0\], a different patient's visit: it sets layanan-mulai/selesai, submits screening answers and sends the report for that record.. Blast radius: other-users.

### 32. ASIK tab origin check uses startsWith without a slash, accepting attacker-prefixed hostnames

medium · conditional · confidence medium · second check: confirmed · `desktop-app/www/src/services/asikLoginService.js:371` · unit review · F-925c60e1c3

- **Holds if:** If the ASIK login page or another page the created tab reaches can redirect to a hostname beginning with 'sehatindonesiaku.kemkes.go.id.' controlled by the attacker.
- Attacker: A party able to cause the ASIK login tab to redirect to a URL whose host starts with 'sehatindonesiaku.kemkes.go.id.' under an attacker domain \(e.g. via an open redirect on ASIK\).
- Path: ensureAsikTab creates the login tab \(asikLoginService.js:358\); waitForTabReady accepts any tab.url starting with ASIK\_ORIGIN \(asikLoginService.js:332\); runInAsikTab repeats the same startsWith check \(asikLoginService.js:371\) and then runs executeScript in the MAIN world with args containing the email/password payload \(asikLoginService.js:374-379\); the injected fetch\('/api/user-management/login', ...\) \(asikLoginService.js:550-557\) resolves against the attacker origin and posts the credentials there.
- Missing control: Protocol and host are not compared exactly \(e.g. new URL\(tab.url\).origin === ASIK\_ORIGIN or startsWith\(ASIK\_ORIGIN + '/'\)\) before injecting script that carries credentials.
- Impact: The operator's ASIK email and password are sent to the attacker origin and the attacker can forge the login response.
- Fix: Parse tab.url and require its origin to equal ASIK\_ORIGIN \(or check startsWith\(ASIK\_ORIGIN + '/'\)\) in waitForTabReady and runInAsikTab before executeScript.
- Second check: confirmed. Both waitForTabReady \(332\) and runInAsikTab \(371\) use startsWith\(ASIK\_ORIGIN\) without a slash or hostname comparison, then inject a MAIN-world script carrying the credentials \(374-379, 550-557\); the missing piece is the external redirect. (`desktop-app/www/src/services/asikLoginService.js:371`) Gain: The operator's ASIK email/password are posted to the attacker origin and the attacker can forge the login response.. Blast radius: other-users.

### 33. Patient row and detail matching use substring includes, so one patient's record can open another patient's row

medium · confidence medium · second check: confirmed · `desktop-app/www/src/services/pelayananScanner.js:730` · unit review · F-fa6bd8ca5c

- Attacker: A patient or registrant who controls their registered name on ASIK \(or the ASIK rows themselves\) and chooses a name containing another patient's name, or any queue with overlapping/duplicate names.
- Path: patient.nama/ticket from the queue is passed by background.js:575 into openPatientInTable args \(pelayananScanner.js:572,658\) -&gt; cleaned to cleanNama/cleanTiket \(pelayananScanner.js:662,813\) -&gt; row is accepted when whole-row text includes that substring \(pelayananScanner.js:727-731,872-874\) and detail page accepted when body text includes the name \(pelayananScanner.js:580-581\) -&gt; first matching row's action button is clicked \(pelayananScanner.js:738,878\) -&gt; background fills screening into that patient's detail page \(background.js:578-618\).
- Missing control: Comparison is includes\(\) on concatenated row/body text instead of exact equality against the ticket or name cell; which row appears first is the inferred runtime step.
- Impact: A wrong patient's 'Mulai'/'Periksa' action is clicked or a wrong detail page is accepted, so one patient's examination data is entered into another patient's medical record.
- Fix: Match ticket and name against normalized individual table cells with exact equality \(prefer ticket\), and verify the opened detail page's ticket/name field equals the target before proceeding.
- Second check: confirmed. The row match and the detail-page check are includes\(\) on concatenated text \(pelayananScanner.js:727-731, 580-581, 871-874\), so an overlapping name or ticket selects the first matching row and clicks its action button. (`desktop-app/www/src/services/pelayananScanner.js:727`) Gain: The tool can silently click the wrong patient's action button \(substring includes\(\) on whole-row text, first match wins\) and enter one patient's screening into another patient's record without the operator choosing it.. Blast radius: other-users.

### 34. Custom headers such as Authorization and apikey are re-sent to every redirect target across origins

medium · conditional · confidence medium · second check: confirmed · `desktop-tauri/src-tauri/src/main.rs:344` · unit review · F-0f25958e69

- **Holds if:** If any endpoint that receives an Authorization or apikey header responds with a cross-origin redirect whose Location the attacker can influence.
- Attacker: The origin a credentialed request is redirected to \(or a party able to influence the Location header of a credentialed endpoint through an open redirect or a response-supplied URL\).
- Path: JS fetch with Authorization/apikey \(e.g. desktop-tauri/www/src/services/encoWebService.js:203, desktop-tauri/www/src/supabase.js:20\) -&gt; desktop-shim.js:609-626 copies all request headers into req.headers -&gt; main.rs:344-350 rebuilds the same custom\_headers on every hop -&gt; main.rs:429-438 follows a 3xx Location with base.join and loops -&gt; the original Authorization/apikey header is sent to the new, different origin.
- Missing control: No origin comparison between the previous URL and next\_url, and no stripping of sensitive request headers \(Authorization, apikey, explicit Cookie\) when the redirect crosses origins, unlike browser fetch.
- Impact: The user's ENCO portal bearer token or Supabase session JWT/apikey is disclosed to the redirect target.
- Fix: When next\_url's origin differs from the current URL's origin, drop Authorization/Cookie/Proxy-Authorization from the headers applied to the next hop.
- Second check: confirmed. enco\_http\_request rebuilds all custom\_headers for each hop and follows base.join\(location\) with no origin comparison or header stripping \(main.rs:340-350, 429-438\). (`desktop-tauri/src-tauri/src/main.rs:344`) Gain: Authorization/apikey headers of the original origin are rebuilt from custom\_headers on every redirect hop and sent to a different origin, which browser fetch would strip.. Blast radius: own.

### 35. resolveRegId falls back to the first unrelated list row when no ticket/NIK matches

medium · confidence medium · second check: confirmed · `desktop-tauri/www/src/pelayananApi.js:716` · unit review · F-178032ea59

- Attacker: Patient/Excel input lacking a matching ticket or NIK, or a list-kunjungan server response whose rows do not match the requested identifiers.
- Path: patient record -&gt; runPelayananApi resolves identifiers at pelayananApi.js:819-827 -&gt; resolveRegId builds a query with empty ticket/nik when both are missing \(pelayananApi.js:651-678\) -&gt; list-kunjungan response rows extracted at pelayananApi.js:680-697 -&gt; match falls back to rows\[0\] at pelayananApi.js:711-716 -&gt; returned reg\_id drives detail fetch \(830\), status start/finish \(869, 1129\), form submit \(1066\) and sent-report \(1153\).
- Missing control: The code does not require that the selected row actually matches the ticket/NIK; if no row matches it silently accepts the first row returned by the server.
- Impact: Screening forms and service status for one patient can be written to another patient's registration in the same faskes \(wrong-patient record corruption/data disclosure\).
- Fix: Only accept a row that matches ticket\_number or nik \(or require rows.length === 1 when no identifier was supplied\); otherwise throw 'reg\_id tidak ditemukan' as at line 718.
- Second check: confirmed. The match expression falls back to rows\[0\] with no requirement that it matched \(pelayananApi.js:711-716\), and that reg\_id drives the detail fetch and service start/finish/submit \(830, 869, 1066\). (`desktop-tauri/www/src/pelayananApi.js:716`) Gain: When no row matches the ticket/NIK, the code silently binds the screening to the first unrelated registration row \(or a 20-row arbitrary page when both identifiers are empty\), so data is written to another patient's registration.. Blast radius: other-users.

### 36. Device-conflict check is a constant-true stub in START and VERIFY\_DEVICE

low · confidence high · second check: confirmed · `G:/My Drive/GitHub/encosiap/desktop-app/www/src/background.js:126` · unit review · F-934e157be9

- **Location check: bad.** no such file in the checkout: G:/My Drive/GitHub/encosiap/desktop-app/www/src/background.js.
- Attacker: A second installation or device using the same account/session, or any extension message sender calling VERIFY\_DEVICE.
- Path: popup sends START -&gt; background.js:1657 \`if \(\!await T\(\)\)\` -&gt; background.js:126 T\(\) returns true unconditionally, so no device verification is done and no DEVICE\_CONFLICT sign-out occurs; VERIFY\_DEVICE at background.js:2192-2193 returns valid:true via the same stub.
- Missing control: A real device-registration/conflict verification; T\(\) is a placeholder that always returns true instead of checking the device.
- Impact: A second device sharing the account is never detected or forced out; the device-binding/licensing control is disabled.
- Fix: Have T\(\) await a real device check \(implement verifyDevice and return its result, failing closed on error\) instead of returning true; also cover the deviceCheck alarm's verifyDevice call.
- Second check: confirmed. T\(\) returns true unconditionally \(background.js:125-127\), so START never triggers DEVICE\_CONFLICT and VERIFY\_DEVICE returns valid:true \(2192-2193\); the gain is a disabled licensing/device-binding check, not new access to data. (`desktop-app/www/src/background.js:126`) Gain: The device-conflict control never fires, so a shared second device is never detected or signed out; no data beyond the shared account is reached.. Blast radius: own.

### 37. Update metadata changelog is rendered without any size or count limit at startup

low · confidence high · second check: confirmed · `G:/My Drive/GitHub/encosiap/desktop-tauri/www/desktop-boot.js:37` · unit review · F-bb36b86149

- **Location check: bad.** no such file in the checkout: G:/My Drive/GitHub/encosiap/desktop-tauri/www/desktop-boot.js.
- Attacker: The server serving the update metadata \(DESKTOP\_R2\_UPDATE\_URL, https:​//apk.enco.web.id/desktop/latest.json\) or any party able to control its response returns a very large changelog array/string or huge version strings.
- Path: Rust enco\_check\_desktop\_update reads the response body with no size bound \(desktop-tauri/src-tauri/src/main.rs:873-918\) and returns changelog as an unbounded Vec&lt;String&gt; -&gt; desktop-boot.js fetchDesktopUpdateMeta \(line 81\) receives upd -&gt; buildUpdatePopupHtml maps every changelog item into an &lt;li&gt; \(desktop-boot.js:37-45\) -&gt; Swal.fire\({ html }\) \(line 154\) or card.innerHTML \(line 104\) inserts the whole string, run automatically on every launch via promptDesktopUpdateIfAvailable\(\).
- Missing control: No cap on the number or total length of changelog entries \(or on the metadata response size\) before building and inserting the HTML.
- Impact: A malicious or compromised update endpoint can freeze or exhaust memory in the desktop app at every startup before the UI is usable; all other strings \(remoteVersion, localVersion, remoteBuild\) are likewise unbounded.
- Fix: Slice/chop the changelog to a reasonable maximum \(e.g. first 50 entries, each max 500 chars\) and bound the rendered version strings before building the HTML, and/or limit the response body size in enco\_check\_desktop\_update.
- Second check: confirmed. res.text\(\) and the changelog Vec are unbounded \(main.rs:873-918\) and every entry is rendered at launch \(desktop-boot.js:37-45, 104, 154\), but the entries are escaped and the endpoint is trusted for the exe, so only a startup DoS is added. (`desktop-tauri/www/desktop-boot.js:37`) Gain: An unbounded changelog or version string can exhaust memory or freeze the UI at startup before the app is usable; it is a minor denial of service, since escapeHtml prevents script injection.. Blast radius: own.

### 38. Native fetch bridge sends cookie-jar credentials on every http\(s\) fetch, ignoring fetch's default "same-origin" credentials mode

low · confidence high · second check: confirmed · `G:/My Drive/GitHub/encosiap/desktop-tauri/www/desktop-shim.js:624` · unit review · F-c90a4f5bb6

- **Location check: bad.** no such file in the checkout: G:/My Drive/GitHub/encosiap/desktop-tauri/www/desktop-shim.js.
- Attacker: Any third-party server the desktop app requests \(for example the announcement endpoint called with no credentials option at desktop-tauri/www/src/services/encoWebService.js:494\); it receives cookies from the native jar for its own host even though the caller omitted credentials or asked for same-origin.
- Path: app call such as encoWebService.js:494 fetch\(url\) with no credentials option -&gt; desktop-shim.js:601 intercepts every ^https?:// URL -&gt; desktop-shim.js:624 sets includeCredentials = \(\(init &amp;&amp; init.credentials\) \!== "omit"\) so an omitted or "same-origin" value becomes true -&gt; Rust enco\_http\_request builds Cookie for the URL from the native jar \(desktop-tauri/src-tauri/src/main.rs:397-404\) -&gt; destination receives cookies.
- Missing control: Honor fetch semantics: send native-jar cookies only when credentials is "include" \(or for a same-origin request when credentials is omitted/"same-origin"\); today only the literal value "omit" suppresses them. Because the app runs at the Tauri origin, every call is cross-origin and therefore credentialed by default.
- Impact: Requests the code intended to be anonymous are authenticated with whatever cookies the native jar holds for the destination host; a server sees session state on public requests, and any state-changing endpoint reachable by such a request runs with the user's cookies.
- Fix: Change line 624 to \`includeCredentials: init &amp;&amp; \(init.credentials === "include" \|\| \(init.credentials === undefined &amp;&amp; /\* same-origin only \*/ false\)\)\` or pass true only when the caller explicitly sets credentials:"include" or when the target URL's origin equals the page origin.
- Second check: confirmed. desktop-shim.js:624 sets includeCredentials = \(credentials \!== "omit"\), ignoring the default "same-origin" mode, and enco\_http\_request then attaches the jar's Cookie header for that URL \(main.rs:397-404\). (`desktop-tauri/www/desktop-shim.js:624`) Gain: Requests the caller intended to be anonymous or same-origin carry the native cookie jar's cookies for the destination host, so a state-changing endpoint on that host runs with the user's session cookies.. Blast radius: own.

### 39. Device verification is hard-coded to succeed in START and VERIFY\_DEVICE

low · confidence high · second check: confirmed · `G:\My Drive\GitHub\encosiap\desktop-tauri\www\src\background.js:126` · unit review · F-2732b369aa

- **Location check: bad.** no such file in the checkout: G:\\My Drive\\GitHub\\encosiap\\desktop-tauri\\www\\src\\background.js.
- Attacker: A user running ENCO Desktop on a second or removed device who invokes START or VERIFY\_DEVICE.
- Path: START at desktop-tauri/www/src/background.js:1657 -&gt; T\(\) at :125 returns true unconditionally -&gt; device-conflict guard skipped; VERIFY\_DEVICE at :2193 returns valid:true from the same T\(\).
- Missing control: T\(\) does not call the imported verifyDevice helper \(imported as l at :65\) and checks no stored session or device token.
- Impact: The one-device/device-conflict restriction is never enforced by the automation start path or the VERIFY\_DEVICE command, so any copy of the app can start automation and report a valid device.
- Fix: Make T\(\) call the imported verifyDevice function and propagate its result; keep the DEVICE\_CONFLICT/error path when verification fails.
- Second check: confirmed. T\(\) at 125-127 returns true and ignores the verifyDevice import at 65; START \(1657\) and VERIFY\_DEVICE \(2193\) both use it, so the one-device restriction is never enforced. (`desktop-tauri/www/src/background.js:125-127`) Gain: the device-conflict guard is dead: T\(\) returns true unconditionally and never calls the imported verifyDevice, so START never returns DEVICE\_CONFLICT and VERIFY\_DEVICE always answers valid:true. Blast radius: own.

### 40. Update manifest and APK URL allowlist accepts non-loopback HTTP and unchecked redirect targets

low · conditional · confidence high · second check: confirmed · `android-app/native-android/EncoNativePlugin.java:512` · unit review · F-523e61a126

- **Holds if:** if the update manifest or an HTTP redirect can be attacker-influenced, for example through a compromised or misconfigured update endpoint or a local test service.
- Attacker: An attacker who can influence the update manifest or a redirect Location, such as a compromised or misconfigured update endpoint or a local HTTP service.
- Path: EncoNativePlugin.java:512 \(repeated at EncoNativePlugin.java:782\) accepts a URL when it merely starts with https:​// or http:​//127.0.0.1, so http:​//127.0.0.1.attacker.example matches the loopback prefix; EncoNativePlugin.java:534 and EncoNativePlugin.java:808 replace currentUrl with new URL\(u, loc\) after a 3xx without rechecking scheme or host, allowing a redirect to cleartext HTTP or any host.
- Missing control: Exact scheme and host validation that is re-applied to every redirect Location.
- Impact: Update manifest and APK traffic can be forced over cleartext HTTP or to an unrelated host, enabling on-path modification or substitution when the SHA-256 is absent or comes from the same redirected response.
- Fix: Parse each URL and require HTTPS with exact allowed hosts \(or literal 127.0.0.1 loopback in local mode\) both initially and after every redirect, with a closed redirect allowlist.
- Second check: confirmed. Lines 512/782 check only a prefix and lines 534/808 follow redirects without revalidation; the code provides no protection once the manifest or a redirect is attacker-influenced. (`android-app/native-android/EncoNativePlugin.java:512`) Gain: the prefix test accepts http:​//127.0.0.1.attacker.example and a redirect Location is followed to cleartext HTTP or any host without rechecking scheme or host, so traffic the allowlist should restrict can be taken over. Blast radius: own.

### 41. Mock offline auth always verifies device and grants plan until 2099

low · confidence high · second check: confirmed · `desktop-app/www/src/auth.js:19` · unit review · F-1356c2650a

- Attacker: Any local user of the desktop app \(the app's own user, who controls the local environment\).
- Path: signInWithGoogle writes a fixed mock session with token 'bypassed-local-token' \(desktop-app/www/src/auth.js:3-15\) -&gt; signOut is a no-op \(:17\) -&gt; background calls verifyDevice which always returns true \(:19; background.js:65, :2193\) -&gt; popup/background call getUserData which always returns id 'local-user-id' and plan\_expires\_at 2099-12-31 \(:20\).
- Missing control: No real Google/Supabase authentication, device-verification or plan-expiry check; the results are hardcoded constants.
- Impact: Every installation counts as a verified device and as a user with an active paid plan, and sign-out cannot revoke it.
- Fix: Use the real Supabase-backed signInWithGoogle/verifyDevice/getUserData implementations \(or a server-checked entitlement\) and clear the session on signOut; if an offline mode is intended, gate it on an explicit offline flag or signed local license.
- Second check: confirmed. signInWithGoogle stores a fixed mock session, signOut is a no-op, and verifyDevice/getUserData return constants \(supabase.js:39 also returns true\), so no device or plan restriction exists. (`desktop-app/www/src/auth.js:19-20`) Gain: every install presents a fixed session, a verified device and a plan valid to 2099, so the intended sign-in, device and plan checks give nothing back. Blast radius: own.

### 42. Unbounded do/while loop over page-controlled panels can hang automation

low · confidence high · second check: confirmed · `desktop-app/www/src/automation.js:2362` · unit review · F-2de6f7915a

- Attacker: The page loaded in the automation tab \(server or page script\) controlling the DOM.
- Path: Page script continuously appends elements matching getPanels\(\) selectors \(automation.js:2110-2114\) while \_fillByLabels runs; each newly seen panel sets changed=true at 2225; the do { ... } while \(changed\) loop at 2218-2362 has no iteration cap and each iteration awaits 150 ms at 2361; the executeScript promise awaited by n\(\) at line 7 never resolves.
- Missing control: No bound on the number of loop iterations or panels processed in \_fillByLabels \(and no timeout on the injected script\).
- Impact: A page can keep the automation permanently busy and leave the extension's running state stuck, denying automation to the user.
- Fix: Add a maximum iteration/panel budget to the do/while loop and stop \(or fail\) once it is reached.
- Second check: confirmed. getPanels\(\) re-queries the DOM each pass and any new panel sets changed=true at 2225; the loop at 2218-2362 has no iteration cap. (`desktop-app/www/src/automation.js:2218-2362`) Gain: a page that keeps appending matching elements keeps the do/while loop alive \(each new panel sets changed=true, 150 ms sleep per pass\), so the injected script never resolves and the running state stays stuck. Blast radius: own.

### 43. Shadow API mode replays every POST twice, duplicating register-ckg submissions

low · confidence high · second check: confirmed · `desktop-app/www/src/pendaftaranApi.js:80` · unit review · F-17c03f495a

- Attacker: Operator configuration \(asik\_api\_mode set to "shadow" via popup.js:3241\) with an ASIK tab open; no malicious input needed.
- Path: getApiMode\(\) returns "shadow" at pendaftaranApi.js:77 -&gt; :80-84 runs directRequest\(POST\) and postViaTab\(POST\) in parallel for the same endpoint -&gt; runPendaftaranApi:1146 calls registerCkg -&gt; state-changing /api/pkg/ssi/register-ckg is submitted twice; the direct result is only compared at :85.
- Missing control: No idempotency guard and no exclusion of mutating endpoints from the shadow comparison request.
- Impact: One registration request creates a duplicate record or one response returns ALREADY\_SCREENED while the other is used as the outcome, leaving inconsistent registration state within the operator's faskes.
- Fix: In shadow mode skip the direct request for mutating endpoints \(or shadow only idempotent checks/lookups\), or perform the direct compare before/after without re-sending register-ckg.
- Second check: confirmed. postJson runs directRequest and postViaTab in parallel for any endpoint in shadow mode \(80-86\), and registerCkg goes through postJson via postWithAuthRetry \(729, 1146\). (`desktop-app/www/src/pendaftaranApi.js:80-86`) Gain: in shadow mode every POST is sent twice \(direct and via tab\) and only the responses are compared, so register-ckg can create a duplicate record. Blast radius: own.

### 44. silentAsikLogin finally block removes a lock it did not acquire

low · confidence high · second check: confirmed · `desktop-app/www/src/services/asikLoginService.js:863` · unit review · F-beee28e6e9

- Attacker: Any concurrent trigger of silentAsikLogin \(background heartbeat at background.js:1626 or 401 recovery at pendaftaranApi.js:246, e.g. from repeated ASIK 401 responses\) controls the timing of overlapping calls.
- Path: Call A sets asik\_login\_lock \(asikLoginService.js:820\); call B enters the try block, sees the lock within 60 s and returns {busy} at asikLoginService.js:817-819; B's finally at asikLoginService.js:861-864 unconditionally removes asik\_login\_lock, so call C passes the check at :817 and sets the lock at :820 while A is still logging in. The same removal happens for no\_credentials/auto\_off/logged\_out/cooldown early returns.
- Missing control: The lock is released on every exit, including exits before acquisition, instead of only releasing a lock this invocation acquired.
- Impact: Multiple parallel silent logins/captcha solves against ASIK run at once, defeating the lock's protection of the portal's attempt/rate budget and spending extra AI captcha calls.
- Fix: Track whether this call set the lock \(e.g. an acquired flag set after line 820\) and remove asik\_login\_lock in finally only when acquired, or move the guard checks before the try/finally.
- Second check: confirmed. The finally at 861-864 removes asik\_login\_lock unconditionally, including on the busy return at 817-819 before this call set it at 820. (`desktop-app/www/src/services/asikLoginService.js:861-864`) Gain: a call that exits early \(busy, no\_credentials, auto\_off, logged\_out, cooldown\) still removes asik\_login\_lock in finally, so a third call can start while the first is still logging in. Blast radius: own.

### 45. Entitlement refresh fails open on network error or non-success response

low (reported medium) · confidence high · second check: confirmed · `desktop-app/www/src/services/encoWebService.js:377` · unit review · F-484b1fd48e

- Attacker: An ENCO Web tenant user whose subscription is expired or whose account is suspended/revoked, who can make requests to enco.web.id fail \(network block, DNS, timeout\).
- Path: loginEncoWeb stores session.entitlement.canOperate from the server at desktop-app/www/src/services/encoWebService.js:284; later refreshEncoWebEntitlement fetch at :309 throws and catch at :376-378 returns {ok:true, canOperate:Boolean\(session.entitlement?.canOperate\)}; popup.js:1174 logs out only when status.unauthorized or \(status.ok &amp;&amp; \!status.canOperate\), so stale canOperate:true keeps the app usable; the non-OK response branch at encoWebService.js:334-335 returns ok:false \(not unauthorized\), which popup.js:1174 also does not log out.
- Missing control: A failed or unsuccessful entitlement refresh is not treated as non-operable/unauthorized, and the cached entitlement has no expiry or last-verified bound.
- Impact: An expired, suspended or revoked tenant keeps using paid features without server approval for as long as verification fails.
- Fix: In the catch return unauthorized/ok:false with canOperate:false \(or deny after a short stored grace period\), and make the popup treat a failed refresh as unverified.
- Second check: confirmed. The catch returns ok:true with the cached canOperate \(encoWebService.js:376-378\) and the non-OK branch returns ok:false \(:334-335\), while popup.js:1174 only logs out on unauthorized or \(ok &amp;&amp; \!canOperate\). (`desktop-app/www/src/services/encoWebService.js:377`) Gain: Client-side entitlement checks keep treating the cached canOperate:true as valid indefinitely while verification fails.. Blast radius: own.

### 46. Account storage key derived by lossy slug can collide between accounts

low · confidence high · not checked · `desktop-app/www/src/services/historyService.js:93` · unit review · F-a652903a36

- Attacker: Another petugas whose nama\_user differs from the victim's only in non-alphanumeric characters or case \(for example 'budi\_santoso' versus 'budi santoso'\), who later signs in on the same browser profile.
- Path: getAuthSessionContext lowercases and replaces every non-\[a-z0-9\] character with '\_' to build the storageKey \(historyService.js:93-97,104-108\) -&gt; getLocalHistory, addLogEntry, deleteLogEntry and clearHistory all read/write that same key \(historyService.js:371,466,516,571,634\) for both accounts.
- Missing control: The slug mapping is not injective and no delimiter/encoding or hash of the raw account id is used to keep distinct accounts in distinct keys.
- Impact: The later account reads and can overwrite the earlier account's cached patient log history on the shared workstation.
- Fix: Derive storageKey with an injective encoding \(for example encodeURIComponent or a hash of the raw nama\_user/tenant id\) instead of replacing characters with '\_'.

### 47. syncCloudR2History has no timeout on fetch, so a stalled response leaves menu permanently locked

low · confidence high · not checked · `desktop-app/www/src/services/historyService.js:259` · unit review · F-19348da5eb

- Attacker: The cloud API server or a network peer that keeps the HTTP response open indefinitely.
- Path: syncCloudR2History adds menu to cloudFetchingMenus \(historyService.js:245\) -&gt; awaits fetch\(listUrl\) without AbortController or timeout \(historyService.js:259, unlike getHistory at historyService.js:393-394\) -&gt; finally at historyService.js:310 never runs while the promise is pending -&gt; every later syncCloudR2History for that menu returns immediately at historyService.js:242.
- Missing control: No request timeout or abort signal \(and the same absence exists for the detail fetch at historyService.js:278 and getHistoryEntryDetail at historyService.js:348\).
- Impact: A slow or hostile server blocks history synchronization for that menu until the extension page reloads, leaving stale local history and pending UI callers waiting.
- Fix: Wrap the fetch calls in an AbortController timeout like getHistory/delete, and make sure cloudFetchingMenus is cleared on timeout.

### 48. Cloud detail fetch writes old account's patient queue into shared active-queue keys without re-checking session

low · confidence high · not checked · `desktop-app/www/src/services/historyService.js:284` · unit review · F-f66ffba359

- Attacker: A second petugas or tenant who signs in while the previous account's syncCloudR2History list/detail fetch is still in flight \(a window widened by the missing timeout\).
- Path: syncCloudR2History captures ctx once \(historyService.js:248\) -&gt; awaits list and detail fetches \(historyService.js:259,278\) with no session re-check -&gt; writes detailData.session.data into global pendaftaranPatients or pelayanan-instan-records \(historyService.js:282-287\) -&gt; popup/background read these shared keys for the new session \(background.js:225, popup.js:2190\).
- Missing control: The active queue keys are not account-scoped and are overwritten without verifying that the fetched session is still the active session of the current account.
- Impact: The next account inherits the previous account's patient queue, and background automation may process those other-account patients under the new session.
- Fix: Scope the active queue keys by account or verify the current session/account and active log id still match before writing the detail data.

### 49. Unescaped Excel, cloud-queue, and page values interpolated into innerHTML

low · confidence high · not checked · `desktop-app/www/src/tabs/pelayanan.js:152` · unit review · F-c1033eb1f5

- Attacker: A party supplying the Excel workbook the operator uploads, the ckgbankot queue API response, or an arbitrary page content that supplies the patient name in the active tab.
- Path: Excel upload parses raw cells into naman/kelas/sekolah with only honorific stripping \(pelayanan.js:693-781, aiService.js:248-264\) or cloud queue data is mapped into excelPatients \(pelayanan.js:319-336\) and updateExcelStatusUI builds option markup by string interpolation into innerHTML \(pelayanan.js:149-153\). The same missing escaping occurs for matched.nama at pelayanan.js:684 and 1261, for name read from the active tab DOM at pelayanan.js:1464 -&gt; noticeBanner.innerHTML at pelayanan.js:1569, and for session fileName/id at pelayanan.js:221-224.
- Missing control: HTML escaping \(or textContent/DOM node creation\) before interpolating values into innerHTML templates.
- Impact: Attacker-controlled HTML markup is injected into the privileged extension popup page. Extension CSP script-src 'self' \(desktop-app/www/manifest.json:26\) blocks inline event handlers, so script execution is not established; the gain is UI spoofing / DOM manipulation such as fake forms, links, or layered elements.
- Fix: Create option and banner nodes with textContent, or escape &amp;, &lt;, &gt;, " and ' before every innerHTML interpolation at lines 149-153, 221-224, 684, 1261 and 1569.

### 50. Unbounded Excel workbook size and file count parsed on the renderer main thread

low · confidence high · not checked · `desktop-app/www/src/tabs/rapihkan-data.js:397` · unit review · F-e75f8ff9db

- Attacker: A party that supplies a spreadsheet file to the operator \(for example another facility or school\), which the operator then selects in the file picker.
- Path: file input change \(rapihkan-data.js:382\) -&gt; loop over every selected file with no count limit \(rapihkan-data.js:394\) -&gt; file.arrayBuffer\(\) loads the whole file into memory \(rapihkan-data.js:396\) -&gt; XLSX.read\(new Uint8Array\(buf\), { type: 'array' }\) parses the entire workbook synchronously with no size or cell limit \(rapihkan-data.js:397\) -&gt; sheet\_to\_json materializes all rows \(rapihkan-data.js:399\) -&gt; cleanAndSplitDatasets processes all rows \(rapihkan-data.js:774\)
- Missing control: No limit on file size, number of selected files, or worksheet row/cell count before arrayBuffer\(\) and XLSX.read\(\).
- Impact: A large or crafted .xlsx/.xls/.csv workbook blocks or exhausts the Electron/WebView renderer \(UI freeze or out-of-memory crash\) during import, potentially losing unsaved UI state in the desktop app.
- Fix: Reject files above a configured size and count before calling arrayBuffer\(\)/XLSX.read\(\), and cap the number of rows read from the sheet.

### 51. enco\_http\_request buffers the whole response with no size limit

low · confidence high · not checked · `desktop-tauri/src-tauri/src/main.rs:458` · unit review · F-e7340950bf

- Attacker: Any remote server the app fetches from, returning an arbitrarily large body.
- Path: JS fetch \(desktop-shim.js:601\) -&gt; invoke enco\_http\_request -&gt; main.rs:458-461 res.bytes\(\).await collects the entire response into memory -&gt; main.rs:469 B64.encode makes another copy -&gt; desktop-shim.js:648-649 decodes and builds a Response in the WebView as well.
- Missing control: No maximum response size; the body is fully buffered and base64-encoded and passed to JS.
- Impact: A large or endless response exhausts memory and can crash the desktop app \(DoS\), and transiently allocates several copies of the body.
- Fix: Stream via res.chunk\(\) and stop with an error once a configurable maximum size is exceeded.

### 52. Hardcoded offline mock session and lifetime plan bypass real auth and device verification

low · confidence high · not checked · `desktop-tauri/www/src/auth.js:3` · unit review · F-d7ab343071

- Attacker: Any local user who launches the desktop-tauri app, with no credentials.
- Path: app start / sign-in -&gt; auth.js:3-15 writes a fixed mock session with hardcoded access/refresh tokens -&gt; auth.js:19 verifyDevice always returns true -&gt; auth.js:20 getUserData returns plan\_expires\_at 2099-12-31 -&gt; auth.js:17 signOut is a no-op, so the mock session is never removed.
- Missing control: No real authentication, device check, or entitlement check is performed; the function always returns fixed truthy values.
- Impact: Every local user is treated as signed in, device-verified, and holding a paid plan until 2099; logout does not sign the user out.
- Fix: Verify the session, device registration and plan with the real backend \(or explicitly gate the offline mode and its plan behind an operator-controlled setting\).

### 53. Tab cleanup closes any browser tab whose title contains "429"

low · confidence high · not checked · `desktop-tauri/www/src/automation.js:1821` · unit review · F-8ad06c2a69

- Attacker: Any web page open in another browser tab, which controls its own document.title, while the user runs the automation.
- Path: Attacker page sets document.title to text containing "429" -&gt; an item error is caught in \_processItem \(automation.js:1787\) and runs the cleanup loop -&gt; chrome.tabs.query\({}\) at automation.js:1816 returns the attacker's tab -&gt; tTitle.includes\("429"\) at automation.js:1821 matches with no URL condition -&gt; chrome.tabs.remove\(t.id\) at automation.js:1822 closes it.
- Missing control: The removed tab's URL/origin is not checked \(the third clause tests form.kemkes.go.id, but the first two match only the title substring "429"\), so any tab of any origin is removed.
- Impact: Whenever one automation item fails, the extension closes unrelated user tabs whose title contains "429", losing that tab's page state and unsaved input.
- Fix: Require the tab URL host to be form.kemkes.go.id \(parsed hostname\) together with the exact title "429" before calling chrome.tabs.remove.

### 54. Tink AES-GCM keyset, AAD and Basic-auth credential for form.kemkes.go.id hardcoded in client source

low · confidence high · not checked · `desktop-tauri/www/src/pelayananApi.js:20` · unit review · F-9823416dbf

- Attacker: Anyone who can read the shipped client bundle or this repository.
- Path: static source -&gt; pelayananApi.js:20-23 FALLBACK\_KEYSET\_STRING, FALLBACK\_AAD, FALLBACK\_BASIC\_AUTH -&gt; interpolated into request configuration at pelayananApi.js:161-163 -&gt; Basic credential sent as authorization header at pelayananApi.js:354 and AES key imported/used at pelayananApi.js:222-229, 259 and 281.
- Missing control: Shared symmetric key and Basic-auth credential are embedded as literal constants rather than provisioned per session/deployment and kept out of the client artifact.
- Impact: Disclosure of the upstream form.kemkes.go.id proxy credential and the AES-GCM key allows anyone with a copy of the extension to call the form API and decrypt/forge Tink ciphertexts.
- Fix: Remove the literal fallback credentials \(or rotate them and load them only from a per-deployment source\); at minimum document that they are public and rotate them.

### 55. AI API calls have no timeout or response-size bound

low · confidence high · not checked · `desktop-tauri/www/src/services/aiService.js:440` · unit review · F-e74bdd40ff

- Attacker: The AI endpoint or network peer answering the request \(config.apiUrl, or a redirect target\) controls the response timing and body.
- Path: detectExcelMappingWithAI issues fetch\(config.apiUrl\) at aiService.js:440 with no AbortController/signal -&gt; awaits res.text\(\)/res.json\(\) at aiService.js:457 and :461 without any byte limit; testAiConnection has the same unbounded fetch at aiService.js:56.
- Missing control: No request timeout and no cap on the response body read from the server, unlike solveAsikCaptcha which aborts after 8 seconds \(aiService.js:534-555\).
- Impact: A hostile or stalled endpoint can leave the Excel mapping flow pending indefinitely or return a very large body that consumes renderer memory.
- Fix: Add an AbortController timeout and a maximum response size/streamed byte cap to both fetches.

### 56. ASIK password is stored in clear text in local extension/app storage

low · confidence high · not checked · `desktop-tauri/www/src/services/asikLoginService.js:43` · unit review · F-d63f549c5b

- Attacker: A local principal able to read the app profile \(IndexedDB/local storage\) or a script running in the app origin.
- Path: Login form password passed to saveAsikCredentials \({email, password}\) -&gt; desktop-tauri/www/src/services/asikLoginService.js:43 writes password as plain text under asik\_login\_credentials in chrome.storage.local \(IndexedDB-backed in desktop-tauri/web-bridge/desktop-shim.js:101\) -&gt; readable whenever the profile storage is accessible.
- Missing control: The saved password is neither encrypted nor kept in an OS keystore \(or omitted in favour of a short-lived token\).
- Impact: An attacker who reads the local storage recovers the victim's ASIK account password, which may also be reusable elsewhere.
- Fix: Store the password encrypted with an OS-protected key or store a server-issued token instead of the plain password.

### 57. Offline login fallback authenticates against client-cached officer credentials

low (reported medium) · conditional · confidence high · second check: confirmed · `desktop-tauri/www/src/services/encoSyncService.js:166` · unit review · F-1f0a8d7091

- **Holds if:** Optional context only: the cache is writable and stale, which holds for every local user of the extension; no external fact is required.
- Attacker: Local desktop/extension user \(or anyone who knows a previously valid officer password\) who logs in while the ckgbankot server is unreachable or returns a non-401/403 status
- Path: Entered password -&gt; loginEnco falls through the endpoint loop on network error or any status other than 400/401/403 \(encoSyncService.js:120-139\) -&gt; reads enco\_users\_raw from chrome.storage.local \(encoSyncService.js:143-151\) -&gt; compares the entered password with cached targetUser.password \(encoSyncService.js:161-166\) -&gt; writes enco\_user\_session with the cached role \(encoSyncService.js:170-175\)
- Missing control: An authoritative server verification \(or a bound, unexpired server-issued token\); the fallback trusts a stale, locally stored and locally writable password/role list instead of denying when the server cannot answer
- Impact: A removed officer, or a user whose password or role was changed on the server, still logs in offline with the old cached password and cached role; a user who can write chrome.storage.local can set a matching password or elevate the cached role
- Fix: Deny login when no server-issued session/token can be verified, or make the offline session explicitly time-bounded and signed and revalidate it against the server when reachable.
- Second check: confirmed. The fallback really compares the entered password with the cached plaintext password and writes a session with the cached role, but the role only gates UI classes \(popup.js:1280,1282\), so the gain stays on the same machine and tenant. (`desktop-tauri/www/src/services/encoSyncService.js:166`) Gain: A stale or cached password still yields a session with the cached role after the server changed or revoked it, and a storage writer can mint a session for any officer with a chosen role without knowing the current password.. Blast radius: own.

### 58. Entitlement check fails open when the ENCO Web server is unreachable

low · confidence high · not checked · `desktop-tauri/www/src/services/encoWebService.js:377` · unit review · F-83fd3272ee

- Attacker: Logged-in ENCO Web client who blocks or drops network access to enco.web.id
- Path: refreshEncoWebEntitlement fetch fails \(encoWebService.js:309,376\) -&gt; catch returns ok:true with the cached session.entitlement.canOperate \(encoWebService.js:377\) -&gt; verifyEncoWebLive in popup keeps the session because it logs out only on unauthorized or ok with \!canOperate \(popup.js:1177-1183\)
- Missing control: Failing closed or enforcing a bounded offline grace period against a stored expiry instead of trusting the cached entitlement indefinitely
- Impact: A tenant whose subscription expired or was suspended server-side keeps operating the client for as long as the server cannot be reached
- Fix: In the catch, deny or check a stored expiry timestamp and set canOperate false once the grace period passed.

### 59. Local history storage key uses a lossy slug, so distinct accounts collide on one storage key

low · confidence high · not checked · `desktop-tauri/www/src/services/historyService.js:93` · unit review · F-a3be6e14ec

- Attacker: Another petugas or tenant whose name/id differs only in case or punctuation \(for example 'Budi Santoso' vs 'Budi\_Santoso', or tenant ids 'a-b' and 'a\_b'\) on the same profile.
- Path: enco\_user\_session.nama\_user or enco\_web\_session tenant/user id -&gt; lowercased and every non-\[a-z0-9\] character replaced with '\_' at desktop-tauri/www/src/services/historyService.js:93 and :104 -&gt; two accounts map to the same enco\_log\_history\_&lt;slug&gt; or enco\_log\_history\_web\_&lt;slug&gt; key -&gt; getLocalHistory \(:368\), getHistory offline fallback \(:445-449\), syncCloudR2History \(:263-268\) and updateLogEntry \(:515-541\) read and overwrite the other account's history and patient snapshots.
- Missing control: An injective \(collision-free\) account key derivation from the account identifier.
- Impact: Two accounts share one local history cache, exposing one petugas' patient log data to the other and overwriting stats when they alternate on the same profile.
- Fix: Derive the key from the full escaped identifier \(for example encodeURIComponent of the raw id, or a hash of mode+raw id\) instead of replacing non-alphanumeric characters with '\_'.

### 60. Read-modify-write of the per-account history object can drop concurrent updates

low · confidence high · not checked · `desktop-tauri/www/src/services/historyService.js:516` · unit review · F-fd7142a450

- Attacker: Concurrent app actions \(a running log update, a background cloud sync, or a history delete/import\) within the same account.
- Path: updateLogEntry reads the whole account history object at desktop-tauri/www/src/services/historyService.js:516, modifies it and writes the full object back at :541; addLogEntry \(:465-492\), deleteLogEntry \(:569-593\) and syncCloudR2History do the same -&gt; syncCloudR2History keeps allHist across a list fetch \(:259\) and a detail fetch \(:278\) before writing it at :303, so entries or stats written to the same storage key during those awaits are replaced by the older snapshot.
- Missing control: Serialization or a per-key merge/lock around read-modify-write of the shared history object.
- Impact: New log entries, progress updates or pending-delete flags can be silently lost, giving incorrect session history and stats.
- Fix: Serialize history mutations per storage key \(a promise queue\) or re-read and merge the affected menu immediately before each storage set instead of writing a stale whole-object snapshot.

### 61. History export and import use the shared legacy storage key instead of the account-scoped key

low · confidence high · not checked · `desktop-tauri/www/src/services/historyService.js:780` · unit review · F-3404d70d2a

- Attacker: Another petugas/account using the same desktop/browser profile, or any user who imports a history file.
- Path: importHistoryData writes under the global STORAGE\_KEY 'enco\_log\_history' at desktop-tauri/www/src/services/historyService.js:848, while every account-scoped function uses enco\_log\_history\_&lt;slug&gt; or enco\_log\_history\_web\_&lt;slug&gt; from getAuthSessionContext \(:93-109\); exportHistoryData reads the same shared STORAGE\_KEY at :780 -&gt; a different account that logs in on the same profile can call exportHistoryData and receive entries left in that key by the previous account, and the importing account's own getHistory/syncCloudR2History never reads them and deletes the legacy key \(:389, :253\).
- Missing control: Binding the export/import storage read/write to the active account key returned by getAccountStorageKey\(\) instead of the global legacy key.
- Impact: History entries \(including snapshot data in 'history'\) imported or left in the legacy key can cross account boundaries on a shared profile, while the importing account loses its imported history.
- Fix: Replace STORAGE\_KEY with await getAccountStorageKey\(\) in exportHistoryData \(:780\) and importHistoryData \(:822, :848\), using the existing account-scoped key.

### 62. ASIK API error message inserted into innerHTML of school selector

low (reported medium) · confidence high · second check: confirmed · `desktop-tauri/www/src/tabs/pelayanan-instan.js:917` · unit review · F-cfde790966

- Attacker: The ASIK API server \(or a response it returns\) that supplies res.body.message on a failed schools request.
- Path: ensureSchoolsLoaded sends FETCH\_ASIK\_SCHOOLS\_API at pelayanan-instan.js:912; background.js:2537-2541 calls fetchAsikSchoolsApi and returns err.message; pelayananApi.js:1328-1329 throws Error\(res.body?.message \|\| ...\) from the remote response; pelayanan-instan.js:917 assigns \`&lt;option value=""&gt;${res?.error \|\| ...}&lt;/option&gt;\` to schEl.innerHTML; Tauri csp is null, so markup in the error message executes.
- Missing control: No escaping of res.error before assignment to innerHTML \(the sibling school option loop at 922-927 uses textContent, but this error branch does not\).
- Impact: Script runs in the desktop webview when the school list fails, with the same storage, cookie and Tauri-command access as the other DOM XSS paths.
- Fix: Create the error option with document.createElement and set textContent instead of innerHTML.
- Second check: confirmed. The error string is assigned to innerHTML at line 917 while the sibling option loop uses textContent, and the message comes from the remote response \(pelayananApi.js:1329\); the real gain is small because it needs a malicious ASIK response. (`desktop-tauri/www/src/tabs/pelayanan-instan.js:917`) Gain: Markup in the error message is parsed as HTML in the Tauri webview \(tauri.conf.json csp is null\), so script from the response reaches the app's storage and the Tauri commands allowed by the capability file.. Blast radius: own.

### 63. Unbounded Excel file size and row count parsed synchronously

low · confidence high · not checked · `desktop-tauri/www/src/tabs/pelayanan.js:705` · unit review · F-b8a32503a8

- Attacker: A party supplying a malicious .xlsx \(for example a compressed zip bomb or a huge sheet\) to the operator.
- Path: File input change \(pelayanan.js:693-697\) -&gt; FileReader.readAsArrayBuffer loads the whole file \(pelayanan.js:877\) -&gt; XLSX.read\(evt.target.result\) and sheet\_to\_json parse every row synchronously with no file.size or sheetRows limit \(pelayanan.js:705-708\) -&gt; parsedRaw maps every row \(pelayanan.js:762-780\).
- Missing control: Check file.size before reading and bound workbook parsing with a row/sheet limit such as SheetJS sheetRows before mapping rows.
- Impact: A small compressed or large workbook can exhaust memory/CPU and freeze the Tauri UI.
- Fix: Reject files above a reasonable byte size before FileReader and pass a maximum sheetRows/sheet limit to XLSX.read, truncating or rejecting excess rows.

### 64. Record status lookup matches attacker-controlled patient name against another record's identifier

low · confidence medium · not checked · `G:\My Drive\GitHub\encosiap\desktop-tauri\www\src\background.js:337` · unit review · F-236e017908

- **Location check: bad.** no such file in the checkout: G:\\My Drive\\GitHub\\encosiap\\desktop-tauri\\www\\src\\background.js.
- Attacker: A malicious spreadsheet author or compromised ASIK response controlling one patient row's nama field.
- Path: Patient row with nama set to a later row's NIK/ticket/id enters the queue -&gt; RUN\_PELAYANAN\_AUTOMATION or processSingleAsikLiveJob calls updatePelayananInstanRecord with that identifier \(background.js:432, :642, :2054\) -&gt; findIndex at :337 matches the earlier row through r.nama === nik before the real row is examined.
- Missing control: Status updates are located by an OR match across nik, nomorTiket, id, and nama instead of one stable unique record key such as recordIndex or id.
- Impact: Status, error, and ticket fields of a different earlier record are overwritten, so a patient can be shown or persisted as done/error while the intended record remains unchanged.
- Fix: Pass the row's stable record key \(for example recordIndex or id\) into updatePelayananInstanRecord and locate the record only by that key, not by nama or other fallback fields.

### 65. asikWebFetch origin allowlist is bypassed by a protocol-relative URL

low · confidence medium · not checked · `android-app/native-android/EncoNativePlugin.java:282` · unit review · F-9d26085e36

- Attacker: A script calling the Capacitor bridge with an attacker-influenced url argument, for example through EncoNative.asikWebFetch.
- Path: EncoNativePlugin.java:282 accepts any string starting with https:​//sehatindonesiaku.kemkes.go.id; EncoNativePlugin.java:340 strips that prefix, so https:​//sehatindonesiaku.kemkes.go.id//attacker.example/ becomes //attacker.example/; EncoNativePlugin.java:353 passes it to fetch\(\) in the silent ASIK WebView, where the browser's default URL resolution turns the network-path reference into https:​//attacker.example/. The same prefix test at EncoNativePlugin.java:238 also accepts later loaded URLs such as https:​//sehatindonesiaku.kemkes.go.id.attacker.example.
- Missing control: A parsed-origin comparison \(scheme, host and port\) instead of startsWith, and rejection of a relative URL beginning with // after the prefix is removed.
- Impact: The intended ASIK-origin restriction is bypassed, letting the bridge issue requests to any HTTPS host with caller-supplied headers and body, credentials:include, and return the attacker-controlled response as an asikWebFetch result.
- Fix: Parse the URL and require an exact normalized origin match, and reject or re-check //-prefixed relative paths and redirects rather than comparing string prefixes.

### 66. Logout deletion ignores cookie Path and Domain on Android

low · conditional · confidence medium · not checked · `android-app/web-bridge/android-shim.js:536` · unit review · F-51f761e6e6

- **Holds if:** ASIK sets any of its session or auth cookies with a Path other than '/' or with a Domain attribute.
- Attacker: The remote ASIK server, through Set-Cookie attributes, sets session cookies with a Path other than '/' or with a Domain attribute; a later user of the same Android app or device then reuses the surviving session.
- Path: ASIK response sets a cookie with Path=/x or Domain=.kemkes.go.id -&gt; native CookieManager stores it -&gt; logout flow asikLoginService.js:128-139 calls chrome.cookies.remove\({url: ASIK\_ORIGIN + cookie.path, name}\) -&gt; shim cookiesApi.remove at android-app/web-bridge/android-shim.js:526-544 sends only 'key=; Expires=...; Path=' + \(details?.path \|\| '/'\) with no Domain at line 536 -&gt; native setCookie expires the host-only root-path cookie and leaves the scoped cookie; \_\_encoClearAsikCookies at line 453 also clears only ASIK\_ORIGIN + '/'.
- Missing control: The deletion cookie does not derive Path from details.url or copy the cookie's Domain, and clearCookies is invoked for the origin root only, so scoped ASIK cookies are not matched and expired.
- Impact: An ASIK session cookie with a Path other than '/' or a Domain attribute survives logout in Android CookieManager, letting a later user continue the previous authenticated session.
- Fix: Parse path and domain from the cookie or details.url and send a matching deletion Set-Cookie with Path and Domain, or clear the ASIK WebView cookies with CookieManager.removeAllCookies.

### 67. Unbounded response body buffered in Electron main process

low · confidence medium · not checked · `desktop-app/main.js:260` · unit review · F-3cba277fd6

- Attacker: Remote server responding to any bridged request \(ASIK, form.kemkes.go.id, a third-party endpoint or a redirect target\) with an oversized body.
- Path: Renderer call enco:http-request at desktop-app/main.js:534 -&gt; handleHttpRequest fetch at desktop-app/main.js:244 -&gt; await res.arrayBuffer\(\) at desktop-app/main.js:260 buffers the entire body, and Buffer.from\(...\).toString\('base64'\) at desktop-app/main.js:261 copies it again -&gt; returned over IPC at desktop-app/main.js:263-270.
- Missing control: No maximum response size or Content-Length or streamed-byte cap before reading the body; only the 30 second abort timer at desktop-app/main.js:232-234 limits time, not bytes.
- Impact: A malicious or compromised server can make the Electron main process allocate very large buffers \(body plus base64\) and be killed for memory exhaustion, stopping background automation.
- Fix: Enforce a maximum response size, rejecting or truncating once Content-Length or streamed bytes exceed a configured limit, before base64 encoding.

### 68. Native fetch bridge follows peer-controlled redirects to any http\(s\) host and returns the body without CORS or host checks

low · confidence medium · not checked · `desktop-app/www/desktop-shim.js:547` · unit review · F-5c9170775b

- Attacker: A server or peer the desktop app fetches \(for example ASIK, enco.web.id, ckgbankot.web.id, api.ipify.org or api.relayrouter.ai\) that controls the Location header of its response.
- Path: window.fetch override checks only /^https?:\\/\\// \(desktop-shim.js:523\) and sets redirect to 'follow' \(desktop-shim.js:547\) -&gt; IPC to main.js handleHttpRequest -&gt; fetch\(urlStr,{redirect}\)\(main.js:244-250\) follows the peer Location header to an arbitrary http\(s\) host, including localhost/LAN -&gt; response body is base64-encoded and returned \(main.js:260-270\) -&gt; shim builds a Response with the bytes \(desktop-shim.js:566-577\), so the page reads the cross-origin body despite CORS.
- Missing control: No allow-list of hosts/ports and no restriction on redirect targets in the fetch bridge; redirect is always 'follow'.
- Impact: A compromised or malicious peer response can make the Electron main process issue HTTP requests to arbitrary internal endpoints and pass their response bodies to renderer code \(SSRF and CORS bypass\); inferred step: Node's fetch follows the cross-origin redirect for the manual request.
- Fix: Restrict bridge URLs and redirect targets to the intended API hosts \(or validate the final response URL against an allow-list and reject private/loopback addresses\).

### 69. AI column mapping output is trusted without validation, allowing prompt injection from Excel cells

low · confidence medium · not checked · `desktop-app/www/src/services/aiService.js:477` · unit review · F-9e08aa986e

- Attacker: Whoever authors the uploaded Excel file \(for example an external school roster supplied to the operator\) controls cell text that is placed into the AI prompt.
- Path: Excel cell text is JSON-stringified into the prompt \(aiService.js:417\) and sent to the AI \(aiService.js:440\); the reply is JSON-parsed and headerRowIndex/mapping are returned unvalidated \(aiService.js:473-479\); callers index rows with the returned mapping \(e.g. pendaftaran.js:1178-1192, pelayanan.js:801-823\) to build patient records submitted to the portal.
- Missing control: No validation of headerRowIndex against the sheet or of mapping indices against column bounds/header names \(only Number.isInteger on headerRowIndex\); model output, steerable by cell text, is used directly.
- Impact: A crafted spreadsheet can make the model return a wrong header row/column mapping so wrong cells are stored and submitted as NIK, name, birth date or clinical measurements.
- Fix: Validate mapping values are integer column indices within the row width and cross-check the chosen columns against expected header tokens; reject or fall back when validation fails.

### 70. Login falls back to client-side password check against editable cached user list

low (reported medium) · confidence medium · second check: confirmed · `desktop-app/www/src/services/encoSyncService.js:166` · unit review · F-94382ecfc6

- Attacker: A low-privilege user of the desktop client who can write chrome.storage.local, or any user during a network failure after an officer's password was changed or revoked.
- Path: When /api/users/verify and /api/enco/login fail or time out at desktop-app/www/src/services/encoSyncService.js:120-139, loginEnco reads enco\_users\_raw from chrome.storage.local at :143-144, matches nama\_user at :156, compares cleanPass with targetUser.password at :161-166 and creates enco\_user\_session with targetUser.role at :170-176; attacker edits the cached record or uses a stale cached password \(the inferred step is that the local app user can write chrome.storage.local\).
- Missing control: No server verification or integrity protection \(signature/HMAC\) of the cached credential list; password and role are trusted from mutable local storage.
- Impact: Offline, an attacker obtains a session and role \(for example an admin role\) of any officer without a valid current password, and old passwords keep working after change or revocation; the gain stays within the same tenant.
- Fix: Sign the cached user list and verify the signature, or allow offline login only with an unexpired server-issued token, and invalidate the cache on logout or credential change.
- Second check: confirmed. The fallback compares against the cached password and stores the cached role \(161-176\), but the role only feeds UI classes \(popup.js:1280,1282\), so the gain is confined to the same machine and tenant. (`desktop-app/www/src/services/encoSyncService.js:166`) Gain: A stale password still yields a session after revocation, and a storage writer can set a matching password and an admin role without the real password.. Blast radius: own.

### 71. Logout leaves enco\_portal\_token in local storage

low · conditional · confidence medium · not checked · `desktop-app/www/src/services/encoSyncService.js:197` · unit review · F-4f4ff591cc

- **Holds if:** If the ckgbankot server accepts enco\_portal\_token as a valid credential after logout.
- Attacker: Anyone who can read the saved token from chrome.storage.local after the officer logs out.
- Path: loginEnco saves a server token as enco\_portal\_token at desktop-app/www/src/services/encoSyncService.js:106-108; logoutEnco removes only enco\_user\_session at :196-198, never enco\_portal\_token.
- Missing control: Logout does not delete or revoke the stored portal token.
- Impact: A copied portal token remains available after logout and stays valid for as long as the server accepts it.
- Fix: Also remove enco\_portal\_token in logoutEnco and revoke it server-side if supported.

### 72. Non-string cloud report message throws in getHumanReason and breaks report loading

low · conditional · confidence medium · not checked · `desktop-app/www/src/services/reportService.js:94` · unit review · F-5bfde165d1

- **Holds if:** A less-trusted writer of a ckgbankot cloud session for this petugas/menu can put a non-string value in a report item's message, error, or reason field.
- Attacker: A party that can write a ckgbankot cloud session for the petugas/menu \(report detail data comes from the cloud endpoint keyed only by petugas name and menu\), or crafted stored queue item fields.
- Path: ckgbankot /api/enco/sessions/detail item {\_status:'error', message:{}} -&gt; reportService.js:357-361 cloudPatients -&gt; reportService.js:370 rawList -&gt; reportService.js:420 map\(normalizeReportItem\) -&gt; reportService.js:204 getHumanReason\('error', item\) -&gt; reportService.js:16 customMsg is a non-string object -&gt; reportService.js:94 customMsg.includes\('429'\) throws TypeError; the map at reportService.js:420 is outside the try/catch at reportService.js:302-418, so getReportData rejects.
- Missing control: Coerce or validate remote report item message fields to strings \(for example String\(customMsg\)\) before using string methods on them.
- Impact: The operator's report view for that menu fails to load or loses the cloud report, a low-value denial of the report feature.
- Fix: Convert customMsg to a string when present \(and coerce item message fields\) in getHumanReason/normalizeReportItem.

### 73. Non-atomic read-modify-write of local\_pendaftaran\_records loses status updates under concurrency

low · confidence medium · not checked · `desktop-app/www/src/supabase.js:297` · unit review · F-a3d9263d4a

- Attacker: Concurrent callers of the storage helpers: the service worker's parallel pelayanan automation \(pelayananConcurrentLimit default 3, desktop-app/www/src/background.js:383\) and the popup's syncPendaftaranPatientsToDatabase/insertPendaftaranRecord, timed by remote ASIK/Kemkes responses and local UI actions.
- Path: Parallel patient handlers \(background.js:383, 2084-2085\) call updatePendaftaranRecordStatus; each awaits chrome.storage.local.get at supabase.js:297, changes its own entry, then awaits chrome.storage.local.set at supabase.js:312. Inferred step: the async get/set pairs interleave, so the later set writes a snapshot taken before the other handler's change, overwriting it. The same get-modify-set pattern exists at supabase.js:85-91, 123-148 and 239-285.
- Missing control: Atomicity around the get-modify-set of local\_pendaftaran\_records \(no lock/serialization or re-read-and-merge before writing\).
- Impact: A patient's status update or newly inserted record is silently overwritten; the record stays at an older status \(for example DONE\_PENDAFTARAN/idle despite being completed\), so it can be shown as pending and processed or submitted to Kemkes again, or its completed status is lost.
- Fix: Serialize every writer to local\_pendaftaran\_records through one in-module promise chain/mutex, or route all updates through a single read-merge-write helper that re-reads storage immediately before writing and merges by nik/id.

### 74. Unbounded Excel workbook size and row count parsed in renderer

low · confidence medium · not checked · `desktop-app/www/src/tabs/pelayanan-instan.js:256` · unit review · F-3fd4331d47

- Attacker: An external party who supplies an .xlsx workbook for the operator to upload.
- Path: excelFileInput change handler line 247 accepts any file -&gt; FileReader.readAsArrayBuffer line 426 loads the whole file -&gt; XLSX.read\(e.target.result\) line 256 parses the archive and sheet with no size or sheetRows limit -&gt; sheet\_to\_json line 258 expands all rows; a large or compressed workbook exhausts renderer memory and CPU.
- Missing control: A maximum upload size and row, column, or sheet parse limits before reading and parsing the workbook.
- Impact: Local denial of service: the operator's desktop app freezes or runs out of memory; no server-side impact.
- Fix: Reject files above a fixed byte limit and pass a bounded sheetRows/range to XLSX.utils.sheet\_to\_json, and validate the row count before rendering.

### 75. Dropdown selector built from unescaped Excel value throws and breaks restored popup state

low · confidence medium · not checked · `desktop-app/www/src/tabs/pelayanan.js:1030` · unit review · F-88f6f55331

- Attacker: A party supplying the Excel workbook \(or cloud queue payload\) that controls the menstruasi/kebugaran cell value for a patient row.
- Path: Excel cell menstruasi/kebugaran -&gt; recordToFieldValues lowercases the value without validation \(pelayananFormHelper.js:405,449; fieldConfig.js defines both as dropdown fields\) -&gt; tryPrefillFromExcel calls selectOption \(pelayanan.js:1236-1249, also applyPatientRecordToForm at 657-670\) -&gt; querySelector interpolates the value unescaped into .dropdown\_\_option\[data-value="..."\] \(pelayanan.js:1030\), throwing DOMException on quotes or backslashes while fieldValues keeps the malformed value -&gt; savePopupState stores it \(pelayanan.js:1294\) -&gt; on a later popup open restoreState calls selectOption without a catch \(inferred popup init call at pelayanan.js:1959-1967\), aborting restoration.
- Missing control: Looking up the option by comparing dataset.value strings \(or CSS.escape\) instead of interpolating the value into a CSS attribute selector.
- Impact: A crafted value causes persistent exception and breakage of the pelayanan tab restore path, or with a crafted selector string causes an arbitrary dropdown option to be clicked; no privilege beyond the operator's own form state is gained.
- Fix: Replace the selector with a dataset comparison, for example Array.from\(element.querySelectorAll\('.dropdown\_\_option'\)\).find\(opt =&gt; opt.dataset.value === String\(val\)\)?.click\(\).

### 76. Concurrent 'Kirim Ulang' calls duplicate portal sync because no in-flight guard exists before the awaits

low · conditional · confidence medium · not checked · `desktop-app/www/src/tabs/scan-hasil.js:270` · unit review · F-0b998e5b18

- **Holds if:** If the portal endpoint inserts a new patient row per sync call rather than upserting by NIK/ticket, the concurrent calls create duplicate patient records.
- Attacker: The local operator \(a rapid second click, or a click during the auto-sync that starts right after a scan\).
- Path: btnScan handler enables btnSync at scan-hasil.js:380 and awaits syncScannedToPortal\(\) for auto-sync at scan-hasil.js:391-392 -&gt; syncScannedToPortal awaits refreshPortalBadge\(\), getLoggedEncoUser\(\) and getLoggedEncoWebSession\(\) at scan-hasil.js:266-268 before setting btnSync.disabled = true at scan-hasil.js:270 -&gt; a second invocation via the still-enabled button \(scan-hasil.js:401\) enters the function -&gt; both invocations loop over scannedList and call syncPatientToCkgbankot \(scan-hasil.js:276\) or syncEntriesBatchToEncoWeb \(scan-hasil.js:317\) concurrently -&gt; inferred duplicate writes if the portal inserts instead of upserting.
- Missing control: No isSyncing flag is checked or set synchronously at function entry, and btnSync is disabled only after three awaits.
- Impact: The same scanned patients are written twice concurrently to ckgbankot.web.id or enco.web.id, creating duplicate requests or duplicate patient records.
- Fix: Set an isSyncing guard and disable btnSync synchronously at the start of syncScannedToPortal\(\), and clear them in finally.

### 77. Backdate validation applied to layanan-mulai is skipped for layanan-selesai

low · conditional · confidence medium · not checked · `desktop-tauri/www/src/pelayananApi.js:1127` · unit review · F-9a018e9048

- **Holds if:** The ASIK set-status endpoint honors the backdate field on layanan-selesai without revalidating it against attend\_date and today.
- Attacker: Caller-supplied screeningDate \(date input or patient attend date\) passed into runPelayananApi options.
- Path: options.screeningDate -&gt; validated into validBackdate at pelayananApi.js:854-861 for the start payload \(867\) -&gt; finishPayload uses raw screeningDate as backdate at pelayananApi.js:1127 -&gt; sent to set-status layanan-selesai at pelayananApi.js:1129.
- Missing control: The finish path does not apply the validBackdate check \(screeningDate &lt; today and &gt;= attend\_date\) and sends any screeningDate, including future or pre-attendance dates.
- Impact: Service completion can be recorded with a backdate/future date that the start path deliberately disallows, corrupting the screening date on the patient's record.
- Fix: Use the same validBackdate value computed at lines 854-861 in finishPayload, or compute and send '' when screeningDate is not today or earlier than attend\_date.

### 78. Profile and faskes identity accepted from page localStorage without binding to current ASIK session

low · conditional · confidence medium · not checked · `desktop-tauri/www/src/pendaftaranApi.js:420` · unit review · F-c73dcc1c23

- **Holds if:** The ASIK backend accepts the faskes\_code/user identity supplied in the request body instead of deriving it solely from the session cookie.
- Attacker: Another account/principal that used the same browser profile and left user\_eksternal in the ASIK origin's localStorage \(or any page script able to write that key\).
- Path: localStorage.user\_eksternal in the ASIK tab \(not cleared by logout, which clears cookies/cache instead; services/asikLoginService.js:121-158\) -&gt; getLocalStorageUser reads it in MAIN world \(pendaftaranApi.js:311-325\) -&gt; getCkgUser fallback returns buildCkgUser\(lsData\) at :418-420 \(Android path :410-412, condition only excludes status 401\) without confirming it belongs to the live session -&gt; buildCkgUser:348-381 sets faskesCode, user\_id and partner\_code from it -&gt; sent as user/faskes\_code/submitter in checkNik \(:455-460\), registerPre \(:476-485\) and registerCkg \(:733-739\).
- Missing control: No verification that the cached user\_eksternal profile matches the current authenticated ASIK session \(for example a successful /me confirmation or a profile bound to the current session identity\) before using it for requests.
- Impact: When the direct /me call fails or is unrecovered, registrations can be attributed to a stale account's faskes/partner/user instead of the current session, writing patient data under the wrong facility/profile.
- Fix: Use the localStorage profile only after confirming it against /me for the current session, or key it to the authenticated user and discard it when the session changes.

### 79. Automation trusts any tab URL that contains the target path substring, without checking origin

low · confidence medium · not checked · `desktop-tauri/www/src/pendaftaranAutomation.js:1622` · unit review · F-fd2e2f2925

- Attacker: A remote page that ends up as the tab's URL \(through a redirect or still-complete previous page containing the path substring\) and controls its DOM and scripts
- Path: target navigation at desktop-tauri/www/src/pendaftaranAutomation.js:1610 -&gt; readiness test only runs \(u \|\| ""\).includes\(pathIndicator\) at :1617 and :1622 -&gt; debugger attaches at :1627 -&gt; executeScript runs in MAIN world on tabId at :5-11, typing NIK/name/WhatsApp/birth date/gender/address \(:1663, :1868, :1878, :1900, :1943, :2192-2195\) and reading DOM/interceptor results \(:1683, :2032, :2292\)
- Missing control: The code checks only that the tab URL contains "ckg-pendaftaran-individu" or "ckg-pendaftaran-anak-sekolah", not that it is on https:​//sehatindonesiaku.kemkes.go.id with the expected path, and it never re-validates the tab origin before later injections or CDP calls.
- Impact: A page on another origin that has the substring in its URL receives the patient's personal data typed into its form and can forge DOM/interceptor results such as VALID, ALREADY\_SCREENED or ticket numbers.
- Fix: Compare the tab URL's origin and pathname with the exact target URL at :1617/:1622 and check the same condition inside executeInTab before injecting.

### 80. logoutEnco leaves the coordinator portal token in local storage

low · conditional · confidence medium · not checked · `desktop-tauri/www/src/services/encoSyncService.js:197` · unit review · F-66f7c6d348

- **Holds if:** A ckgbankot endpoint accepts the token returned at login as a bearer credential.
- Attacker: Next user of the desktop or any reader of chrome.storage.local after logout or account switch
- Path: loginEnco writes enco\_portal\_token when the server returns a token \(encoSyncService.js:107\) -&gt; logoutEnco removes only enco\_user\_session \(encoSyncService.js:197\) -&gt; the previous officer's token \(and enco\_users\_raw\) remain in local storage after the logout button or account switch that calls logoutEnco \(popup.js:1087,1310\)
- Missing control: Removing all authentication artifacts \(enco\_portal\_token and cached user records\) on logout
- Impact: The prior officer's bearer token survives logout and can be reused as long as the server accepts it; a later user or storage reader obtains a credential for the previous session
- Fix: Add enco\_portal\_token and enco\_users\_raw to the keys removed by logoutEnco.

### 81. logoutEncoWeb skips server-side token revocation by default

low · confidence medium · not checked · `desktop-tauri/www/src/services/encoWebService.js:196` · unit review · F-ba20a24da8

- Attacker: Holder of a copied ENCO Web bearer token \(e.g. from local storage or a compromised page/extension\) after the user logs out or switches account
- Path: loginEncoWeb stores the bearer token in enco\_web\_session \(encoWebService.js:275-284\) -&gt; logoutEncoWeb calls /api/saas/auth/logout only when notifyServer is true, and the default is false \(encoWebService.js:196-204\) -&gt; the account-switch path in popup calls logoutEncoWeb\(\) with no argument \(popup.js:1478\), so only local storage is cleared \(encoWebService.js:208\); inferred step: the server keeps the token valid until /api/saas/auth/logout or expiry
- Missing control: Revoking the server-side session on every logout/account switch \(or defaulting notifyServer to true\)
- Impact: The old ENCO Web session token remains valid on the server after the local session is gone, so a stolen token keeps its access
- Fix: Default notifyServer to true in logoutEncoWeb, and call it with notifyServer: true on the account-switch path.

### 82. ASIK tab origin check uses substring match, so a spoofed URL passes as SehatIndonesiaKu

low · confidence medium · not checked · `desktop-tauri/www/src/services/pelayananScanner.js:33` · unit review · F-752eca456d

- Attacker: A malicious page whose tab the scanner is pointed at, with a URL such as https:​//evil.example/?sehatindonesiaku.kemkes.go.id/ckg-pelayanan.
- Path: attacker URL contains both substrings -&gt; scanPelayananTable check at desktop-tauri/www/src/services/pelayananScanner.js:33 \(and isCkgPelayananPage at :15\) uses String.includes instead of a parsed hostname -&gt; navigation is skipped because the URL contains 'ckg-pelayanan' \(:38\) -&gt; chrome.scripting.executeScript in the tab's MAIN world \(:62, :156, :251\) reads the attacker DOM rows as ASIK patients \(:290-320\); openPatientInTable \(:567\) and extractDetailPatientState \(:1030\) also never validate the tab origin -&gt; attacker-chosen nama, nomorTiket, NIK flow back to the caller. The step that the caller passes a tab the attacker can control is inferred from the exported API.
- Missing control: An exact origin check \(new URL\(tab.url\).hostname === 'sehatindonesiaku.kemkes.go.id' and pathname prefix\) instead of substring matching, applied in every function that executes script in the tab.
- Impact: Attacker-controlled DOM is accepted as the ASIK patient table, so the automation processes attacker-chosen patients/identifiers and attacker-controlled detail fields instead of the real Kemkes data.
- Fix: Parse tab.url with new URL and compare hostname equality plus pathname.startsWith\('/ckg-pelayanan'\) in scanPelayananTable and isCkgPelayananPage, and re-check the origin in openPatientInTable, confirmMulaiPemeriksaanIfPresent, extractDetailPatientState and returnToPelayananTable.

### 83. Pending tatalaksana item skipped when status contains 'selesai'

low · conditional · confidence medium · not checked · `desktop-tauri/www/src/services/tatalaksanaApi.js:226` · unit review · F-f90107385a

- **Holds if:** The ASIK detail-tatalaksana response can label a not-yet-submitted item with a status string containing 'selesai' or 'sudah', such as 'Belum Selesai'.
- Attacker: The ASIK server response \(peer\) controls each tatalaksana item's status string returned by /api/pkg/ssi/detail-tatalaksana
- Path: allItems from tatRes.body.data.tatalaksana at tatalaksanaApi.js:210 -&gt; pendingItems filter normalizes item.status at :225 -&gt; substring test st.includes\('selesai'\) at :226 excludes the item -&gt; if all items are excluded the function returns status 'already-done' at :230-238 and never calls formApiPost/FORM\_SUBMIT\_TATALAKSANA\_URL at :285
- Missing control: The filter tests substring 'selesai'/'sudah' instead of an exact completed status or excluding negated statuses such as 'belum selesai'.
- Impact: Tatalaksana forms for a patient whose status is e.g. 'Belum Selesai' are treated as already complete, so follow-up data is never submitted to ASIK.
- Fix: Compare the normalized status against an explicit set of completed values, or reject only statuses that do not start with 'belum' \(and similar negations\).

### 84. XML-invalid noncharacters U+FFFE/U+FFFF pass through xmlEscape and corrupt exported worksheet

low · confidence medium · not checked · `desktop-tauri/www/src/services/xlsxBuilder.js:258` · unit review · F-0c827ebf86

- Attacker: Author of a raw spreadsheet/CSV file imported into Rapihkan Data \(or any caller passing untrusted record values to buildTemplateWorkbookBytes/buildErrorReportWorkbookBytes\), who controls cell text.
- Path: uploaded cell text -&gt; SheetJS read \(desktop-tauri/www/src/tabs/rapihkan-data.js:399\) -&gt; String\(v\).trim\(\) in getCell \(desktop-tauri/www/src/services/dataCleanerService.js:655\) copied to a bucket field such as DETAIL ALAMAT DOMISILI \(dataCleanerService.js:759\) -&gt; buildTemplateWorkbookBytes rows mapping \(xlsxBuilder.js:612-618\) -&gt; buildSheetXml value branch \(xlsxBuilder.js:473\) -&gt; xmlEscape \(xlsxBuilder.js:255-264\) only strips C0/DEL and leaves U+FFFE/U+FFFF -&gt; UTF-8 encoding into xl/worksheets/sheetN.xml \(xlsxBuilder.js:295-296\) -&gt; spreadsheet XML parser receives a character forbidden by XML 1.0.
- Missing control: xmlEscape does not remove or OOXML-escape the XML 1.0-forbidden noncharacters U+FFFE and U+FFFF, although it removes C0 controls and DEL.
- Impact: Attacker-supplied imported data makes the generated .xlsx not well-formed; Excel/LibreOffice reports corruption or repairs the file and the officer's export of the patient data is broken or partially lost.
- Fix: Extend the character-strip regex in xmlEscape to also remove U+FFFE and U+FFFF \(for example add .replace\(/\[\\uFFFE\\uFFFF\]/g, ""\)\), or emit them as \_xHHHH\_ escapes.

### 85. AI API key loaded into hidden DOM field for non-admin roles \(role gate is CSS-only\)

low · conditional · confidence medium · not checked · `desktop-tauri/www/src/tabs/konfigurasi.js:1070` · unit review · F-9ae8c56e2a

- **Holds if:** The packaged Tauri webview lets a non-admin user inspect or execute script in the page DOM \(e.g. devtools or a global script entry point\).
- Attacker: A non-admin \(CLIENT\) user of the desktop app who shares the same webview and can inspect or script the page DOM.
- Path: non-admin opens settings panel -&gt; popup.js:1130/1280 adds body class enco-no-ai-config -&gt; index.html:34 hides .ai-admin-only-feature with display:none only -&gt; konfigurasi.js:1068-1070 getAiConfig\(\) fills inputAiKey.value with cfg.apiKey \(and config handlers at 1082-1096 let the hidden field be saved/tested\)
- Missing control: konfigurasi.js never checks the user's role before rendering, populating and binding the AI config section; the \(Admin &amp; Superadmin Only\) restriction is enforced only by a CSS class on the document body.
- Impact: A non-admin can read the configured Gemini/RelayRouter API key from the hidden password input and change the saved AI configuration \(saveAiConfig at 1073-1080\), using the key or breaking the AI feature.
- Fix: Read the role in konfigurasi.js and skip building/binding the AI section \(or at least skip setting inputAiKey.value and exposing save/test handlers\) when the role is not ADMIN/SUPERADMIN.

### 86. xmlEscape leaves XML 1.0 illegal characters \(U+FFFE, U+FFFF\) in cell text

low · conditional · confidence low · not checked · `desktop-app/www/src/services/xlsxBuilder.js:258` · unit review · F-32c77c7a99

- **Holds if:** If an imported cell can carry U+FFFE/U+FFFF through the reader and the spreadsheet application rejects or repairs XML containing those characters.
- Attacker: The party that supplies an imported spreadsheet whose cell text is passed to the workbook builder as records \(data from a remote source / uploaded file\).
- Path: imported cell string \(e.g. PROVINSI/KAB/KOTA/SEKOLAH/alamat kept raw by dataCleanerService.js:655,759,791\) -&gt; buildTemplateWorkbookBytes rows map \(xlsxBuilder.js:612-618\) -&gt; buildSheetXml string cell branch \(xlsxBuilder.js:473\) -&gt; xmlEscape \(xlsxBuilder.js:255-264\) whose regex only strips C0 controls and DEL and passes U+FFFE/U+FFFF through -&gt; generated worksheet XML contains characters forbidden by XML 1.0 -&gt; spreadsheet application rejects or repairs the workbook \(inferred step\).
- Missing control: The sanitizer does not remove XML 1.0 non-characters U+FFFE and U+FFFF \(nor check for valid XML 1.0 Char range\) before writing text into sheet XML.
- Impact: An attacker-controlled value can make the exported .xlsx malformed, causing Excel/LibreOffice to prompt for repair or drop data in the operator's exported workbook.
- Fix: In xmlEscape also strip/replace U+FFFE and U+FFFF \(e.g. add them to the regex or filter to the XML 1.0 valid character ranges\).

## Primitives

The second check found each of these to be a real weakness that an attacker cannot exploit alone: it needs another defect or a condition. Fix it when the condition can come true.

- F-21da67a9da: Privileged preload IPC bridge has no sender-origin check and no navigation guard (medium, `desktop-app/main.js:534`, unit review). Would need: A navigation of the main window from app:​//enco to an attacker origin \(a dragged link, or an XSS in the app content\); the app has no will-navigate guard.. Would give: Full use of the encoDesktop bridge: ASIK/form cookies, authenticated arbitrary HTTP requests, file save dialog and external URL opening..
- F-3edf9f28fa: Spreadsheet school/class \(and raw NIK\) values are interpolated into Runtime.evaluate JS source without escaping backslashes or quotes (medium, `desktop-app/www/src/pelayananInstanAutomation.js:403`, unit review). Would need: A caller that invokes the exported runFlow with imported spreadsheet values; the only importer in the repository \(background.js:47\) never calls it \(the \`a\` at background.js:2718 is the sendResponse parameter\).. Would give: Arbitrary JavaScript in the operator's authenticated ASIK/Kemkes page, exposing page data and the session and allowing actions as the operator..
- F-4c5a9f4291: Update command downloads and executes an executable from any https URL with only an optional, caller-supplied SHA-256 (medium, `desktop-tauri/src-tauri/src/main.rs:999`, unit review). Would need: Script execution in the WebView \(for example a DOM XSS in the app's UI\) to call enco\_download\_and\_apply\_update.. Would give: Arbitrary code execution as the logged-on user: an exe from any https URL \(or http:​//127.0.0.1\) is written to temp and run by PowerShell..
- F-94bf590981: APK update download has no size limit (low, `android-app/native-android/EncoNativePlugin.java:836`, unit review). Would need: control of the update server or a redirect target \(or a local HTTP service reached through the loopback allowance\). Would give: unbounded writes to the app cache until the device is out of storage.
- F-1a3adc9bda: APK integrity check is skipped when the manifest omits sha256 (low, `android-app/native-android/EncoNativePlugin.java:861`, unit review). Would need: a manifest that omits sha256, or the redirect/cleartext gap of F-523e61a126. Would give: installation of a corrupted or substituted APK after the user taps Update.

## Facts for the owners

Each item is a candidate that one fact outside what the agents could read decides: in a deployed setting, another service, or another repository. Check the fact; when it holds, the candidate is a defect.

- The remote CKG Bankot server returns queue fields without HTML-encoding them. Decides the conditional finding F-ec4975fb5d.
- The ckgbankot.web.id /api/enco/\* endpoints accept requests without verifying enco\_portal\_token and scope data by the client-supplied petugas value. Decides the conditional finding F-3b81054b2c.
- An older session entry in the cloud list has a non-numeric string total \(the client sends no auth header when posting sessions to /api/enco/sessions, historyService.js:177-185\). Decides the conditional finding F-3c4dfc7aea.
- The cloud session API can return a fileName or id containing attacker markup for the victim petugas. Decides the conditional finding F-3bff613e8c.
- The ckgbankot API authorizes requests using only the petugas value supplied in the query/body and verifies no session cookie, token, or other credential. Decides the conditional finding F-bc8bfba424.
- The ckgbankot /api/enco/sessions and /api/enco/sessions/detail endpoints authorize reads only by the petugas and menu query parameters and return session data to an unauthenticated caller. Decides the conditional finding F-786df3442d.
- If another local principal or page script can read the desktop app's chrome.storage.local. Decides the conditional finding F-a87096dc08.
- If the ASIK login page or another page the created tab reaches can redirect to a hostname beginning with 'sehatindonesiaku.kemkes.go.id.' controlled by the attacker. Decides the conditional finding F-925c60e1c3.
- If any endpoint that receives an Authorization or apikey header responds with a cross-origin redirect whose Location the attacker can influence. Decides the conditional finding F-0f25958e69.
- if the update manifest or an HTTP redirect can be attacker-influenced, for example through a compromised or misconfigured update endpoint or a local test service. Decides the conditional finding F-523e61a126.
- Optional context only: the cache is writable and stale, which holds for every local user of the extension; no external fact is required. Decides the conditional finding F-1f0a8d7091.
- ASIK sets any of its session or auth cookies with a Path other than '/' or with a Domain attribute. Decides the conditional finding F-51f761e6e6.
- If the ckgbankot server accepts enco\_portal\_token as a valid credential after logout. Decides the conditional finding F-4f4ff591cc.
- A less-trusted writer of a ckgbankot cloud session for this petugas/menu can put a non-string value in a report item's message, error, or reason field. Decides the conditional finding F-5bfde165d1.
- If the portal endpoint inserts a new patient row per sync call rather than upserting by NIK/ticket, the concurrent calls create duplicate patient records. Decides the conditional finding F-0b998e5b18.
- The ASIK set-status endpoint honors the backdate field on layanan-selesai without revalidating it against attend\_date and today. Decides the conditional finding F-9a018e9048.
- The ASIK backend accepts the faskes\_code/user identity supplied in the request body instead of deriving it solely from the session cookie. Decides the conditional finding F-c73dcc1c23.
- A ckgbankot endpoint accepts the token returned at login as a bearer credential. Decides the conditional finding F-66f7c6d348.
- The ASIK detail-tatalaksana response can label a not-yet-submitted item with a status string containing 'selesai' or 'sudah', such as 'Belum Selesai'. Decides the conditional finding F-f90107385a.
- The packaged Tauri webview lets a non-admin user inspect or execute script in the page DOM \(e.g. devtools or a global script entry point\). Decides the conditional finding F-9ae8c56e2a.
- If an imported cell can carry U+FFFE/U+FFFF through the reader and the spreadsheet application rejects or repairs XML containing those characters. Decides the conditional finding F-32c77c7a99.

## Refuted and not security

The second check refuted each of these, or found no security effect. The checker is a model too: read the reason before you close one.

- F-7ad0de1c42: Service is completed even when item forms failed to submit. not-security: run\(\) calls finishPelayanan unconditionally \(automation.js:750\) and background.js:628-629 accepts pelayananFinished without checking failedItems, but the effect is a prematurely completed record for the operator's own request, with no attacker access or privilege. (`desktop-tauri/www/src/automation.js:750`)
- F-a19dc26c1f: Any navigation away from detail-pemeriksaan is reported as service finished. not-security: checkAlreadyFinished returns true whenever location.href lacks detail-pemeriksaan \(automation.js:826\), and the same assumption is used at :947 and :982, but this only produces a false success for the operator's own run. (`desktop-tauri/www/src/automation.js:826`)
- F-e88d50e9e8: finishPelayanan treats any URL without 'detail-pemeriksaan' as confirmed completion. not-security: Treating any non-detail URL as success is a real correctness bug that can leave a service incomplete, but it gives no attacker access or data; it is a wrong result in the operator's own flow. (`desktop-app/www/src/automation.js:826`)
- F-85db09dbe4: Unescaped session total in session-picker innerHTML enables stored DOM XSS. refuted: The extension's CSP \(script-src 'self'; object-src 'self'\) blocks inline script and event handlers, and innerHTML is set on a &lt;select&gt;, which drops non-option markup, so the claimed DOM XSS cannot execute. (`desktop-app/www/manifest.json:25`)
- F-825ad0a36d: Trusted Kemkes origin is checked with String.includes instead of the URL hostname. refuted: In the desktop-tauri runtime chrome.tabs.get returns null, tabs.update is a no-op and scripting.executeScript returns \[\], so lastMainUrl is never set from a URL and no navigation or script fill against it happens. (`desktop-tauri/www/desktop-shim.js:525`)
- F-e84106ca6e: Error cleanup closes unrelated tabs whose title contains '429'. not-security: The broad match at 1819-1822 is real, but the only attacker-controllable outcome is closing the page's own tab; closing unrelated tabs is a correctness bug triggered by an automation error. (`desktop-app/www/src/automation.js:1816-1822`)
- F-f2f8277a45: Tink AES key, AAD and Basic Auth credential hardcoded as client fallback. refuted: The values are published by the upstream site and fetched at runtime \(141-174\), so the hardcoded fallback adds no confidentiality loss; no secret is protected by a missing control here. (`desktop-app/www/src/pelayananApi.js:141-174`)

## Sources

- report\findings.json

<sub>Automated review. It does not replace human review.</sub>
