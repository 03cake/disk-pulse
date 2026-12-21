const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("diskPulse", {
  chooseFolder: () => ipcRenderer.invoke("choose-folder"),
  getSystemInfo: () => ipcRenderer.invoke("get-system-info"),
  scanFolder: (path) => ipcRenderer.invoke("scan-folder", path),
  getChildren: (path) => ipcRenderer.invoke("get-children", path),
  openPath: (path) => ipcRenderer.invoke("open-path", path),
  showInFolder: (path) => ipcRenderer.invoke("show-in-folder", path),
  trashPath: (path) => ipcRenderer.invoke("trash-path", path)
});
