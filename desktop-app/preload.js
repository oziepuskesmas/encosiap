/**
 * preload.js
 * Bridge aman antara renderer ENCO dan proses utama Electron.
 */
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("encoDesktop", {
  httpRequest: (req) => ipcRenderer.invoke("enco:http-request", req),
  cookiesGetAll: (details) => ipcRenderer.invoke("enco:cookies-get-all", details),
  cookiesSet: (details) => ipcRenderer.invoke("enco:cookies-set", details),
  cookiesRemove: (details) => ipcRenderer.invoke("enco:cookies-remove", details),
  saveFile: (payload) => ipcRenderer.invoke("enco:save-file", payload),
  openExternal: (url) => ipcRenderer.invoke("enco:open-external", url),
  getAppInfo: () => ipcRenderer.invoke("enco:app-info"),
  windowMinimize: () => ipcRenderer.invoke("enco:window-minimize"),
  windowToggleMaximize: () => ipcRenderer.invoke("enco:window-toggle-maximize"),
  windowClose: () => ipcRenderer.invoke("enco:window-close"),
  windowHideToTray: () => ipcRenderer.invoke("enco:window-hide-to-tray"),
  windowIsMaximized: () => ipcRenderer.invoke("enco:window-is-maximized"),
  setRunningState: (running) => ipcRenderer.invoke("enco:set-running-state", Boolean(running)),
  showNotification: (payload) => ipcRenderer.invoke("enco:show-notification", payload),
  onWindowMaximizedChange: (cb) => {
    if (typeof cb !== "function") return () => {};
    const handler = (_ev, val) => cb(Boolean(val));
    ipcRenderer.on("enco:window-maximized-changed", handler);
    return () => ipcRenderer.removeListener("enco:window-maximized-changed", handler);
  }
});
