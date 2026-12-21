const { app, BrowserWindow, dialog, ipcMain, shell } = require("electron");
const fs = require("fs");
const path = require("path");
const os = require("os");
const { execFile } = require("child_process");

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 920,
    minHeight: 620,
    title: "Disk Pulse",
    backgroundColor: "#09111f",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  win.loadFile("index.html");
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

ipcMain.handle("choose-folder", async () => {
  const result = await dialog.showOpenDialog({
    properties: ["openDirectory"]
  });
  return result.canceled ? null : result.filePaths[0];
});

ipcMain.handle("get-system-info", async () => {
  const cpu = os.cpus();
  return {
    platform: process.platform,
    arch: process.arch,
    hostname: os.hostname(),
    homeDir: os.homedir(),
    tempDir: os.tmpdir(),
    cpuModel: cpu[0]?.model || "Unknown",
    cpuCount: cpu.length,
    totalMemory: os.totalmem()
  };
});

ipcMain.handle("scan-folder", async (_event, targetPath) => {
  return scanFolder(targetPath);
});

async function scanFolder(rootPath) {
  let fileCount = 0;
  let folderCount = 0;
  let totalSize = 0;
  const largestFiles = [];
  const extensionSizes = {};

  async function walk(currentPath) {
    let entries;
    try {
      entries = await fs.promises.readdir(currentPath, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      const fullPath = path.join(currentPath, entry.name);
      try {
        if (entry.isDirectory()) {
          folderCount++;
          await walk(fullPath);
        } else if (entry.isFile()) {
          const stat = await fs.promises.stat(fullPath);
          fileCount++;
          totalSize += stat.size;
          const ext = (path.extname(entry.name).slice(1) || "No extension").toLowerCase();
          extensionSizes[ext] = (extensionSizes[ext] || 0) + stat.size;
          largestFiles.push({ name: entry.name, path: fullPath, size: stat.size });
        }
      } catch {
        // Skip entries that become unavailable or cannot be read.
      }
    }
  }

  await walk(rootPath);
  largestFiles.sort((a, b) => b.size - a.size);

  const extensions = Object.entries(extensionSizes)
    .map(([name, size]) => ({ name, size }))
    .sort((a, b) => b.size - a.size)
    .slice(0, 12);

  return { rootPath, totalSize, fileCount, folderCount, largestFiles: largestFiles.slice(0, 100), extensions };
}

ipcMain.handle("open-path", async (_event, targetPath) => {
  await shell.openPath(targetPath);
});

ipcMain.handle("show-in-folder", async (_event, targetPath) => {
  shell.showItemInFolder(targetPath);
});

ipcMain.handle("get-children", async (_event, targetPath) => {
  const entries = await fs.promises.readdir(targetPath, { withFileTypes: true });
  const items = [];
  for (const entry of entries) {
    const fullPath = path.join(targetPath, entry.name);
    try {
      const stat = await fs.promises.stat(fullPath);
      items.push({
        name: entry.name,
        path: fullPath,
        isDirectory: entry.isDirectory(),
        size: stat.size,
        modified: stat.mtimeMs
      });
    } catch {
      // Skip inaccessible entries.
    }
  }
  return items.sort((a, b) => Number(b.isDirectory) - Number(a.isDirectory) || a.name.localeCompare(b.name));
});

ipcMain.handle("trash-path", async (_event, targetPath) => {
  try {
    await shell.trashItem(targetPath);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error.message };
  }
});
