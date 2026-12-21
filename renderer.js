const colors = ["#5d8cff", "#35c8be", "#9d75ff", "#ffad66", "#f36f9b", "#4dbb73", "#e7c85d", "#66859e", "#ba82d8", "#ef7f64", "#62b7dd", "#8f9bb3"];

let scan = null;
let currentPath = null;
let browserItems = [];
let currentView = "overview";
let selectedItem = null;
const folderHistory = [];

const $ = (id) => document.getElementById(id);

async function init() {
  const info = await window.diskPulse.getSystemInfo();
  $("systemName").textContent = `${info.platform} · ${info.arch}`;
  $("systemDetails").textContent = `${info.cpuCount} CPUs · ${formatBytes(info.totalMemory)} RAM`;
  $("memorySize").textContent = formatBytes(info.totalMemory);
  bindEvents();
}

function bindEvents() {
  document.querySelectorAll(".nav-btn").forEach((button) => {
    button.addEventListener("click", () => switchView(button.dataset.view));
  });
  $("chooseFolder").addEventListener("click", chooseFolder);
  $("dropChoose").addEventListener("click", chooseFolder);
  $("backButton").addEventListener("click", goBack);
  $("trashButton").addEventListener("click", trashSelected);

  $("fileSearch").addEventListener("input", () => renderBrowser($("fileSearch").value));
  $("largestSearch").addEventListener("input", () => renderLargest($("largestSearch").value));

  const drop = $("dropZone");
  drop.addEventListener("dragover", (event) => { event.preventDefault(); drop.classList.add("dragging"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("dragging"));
  drop.addEventListener("drop", async (event) => {
    event.preventDefault();
    drop.classList.remove("dragging");
    const file = event.dataTransfer.files[0];
    if (file?.path) {
      const stat = await window.diskPulse.getChildren(file.path).catch(() => null);
      if (stat) analyze(file.path);
    }
  });
}

async function chooseFolder() {
  const selected = await window.diskPulse.chooseFolder();
  if (selected) analyze(selected);
}

async function analyze(folderPath) {
  currentPath = folderPath;
  $("currentPath").textContent = folderPath;
  $("totalSize").textContent = "Scanning…";
  $("totalLabel").textContent = "Please wait";
  try {
    scan = await window.diskPulse.scanFolder(folderPath);
    renderOverview();
    await loadBrowser(folderPath);
  } catch (error) {
    toast("Unable to scan that folder");
  }
}

function renderOverview() {
  $("totalSize").textContent = formatBytes(scan.totalSize);
  $("totalLabel").textContent = "across selected folder";
  $("fileCount").textContent = scan.fileCount.toLocaleString();
  $("folderCount").textContent = scan.folderCount.toLocaleString();
  $("donutSize").textContent = formatBytes(scan.totalSize);

  const gradients = scan.extensions.map((item, index) => {
    const start = scan.extensions.slice(0, index).reduce((sum, x) => sum + x.size, 0);
    const end = start + item.size;
    const startPct = scan.totalSize ? start / scan.totalSize * 100 : 0;
    const endPct = scan.totalSize ? end / scan.totalSize * 100 : 0;
    return `${colors[index % colors.length]} ${startPct}% ${endPct}%`;
  });
  $("donut").style.background = scan.extensions.length ? `conic-gradient(${gradients.join(",")})` : "conic-gradient(#263650 0 100%)";
  $("legend").innerHTML = scan.extensions.map((item, index) =>
    `<div class="legend-row"><i style="background:${colors[index % colors.length]}"></i><strong>${escapeHtml(item.name)}</strong><span>${formatBytes(item.size)}</span></div>`
  ).join("") || '<div class="empty">No files</div>';

  $("largestPreview").innerHTML = scan.largestFiles.slice(0, 5).map((file) =>
    `<div class="largest-row" data-path="${escapeAttr(file.path)}">
      <div class="file-icon">${escapeHtml(file.name.split(".").pop()?.slice(0, 3) || "FILE")}</div>
      <div><strong>${escapeHtml(file.name)}</strong><small>${escapeHtml(file.path)}</small></div>
      <span>${formatBytes(file.size)}</span>
    </div>`
  ).join("") || '<div class="empty">No files found</div>';

  document.querySelectorAll(".largest-row").forEach((row) => {
    row.addEventListener("dblclick", () => window.diskPulse.openPath(row.dataset.path));
  });
  renderLargest("");
}

async function loadBrowser(folderPath) {
  try {
    if (currentPath && folderPath !== currentPath && folderHistory[folderHistory.length - 1] !== currentPath) {
      folderHistory.push(currentPath);
    }
    currentPath = folderPath;
    browserItems = await window.diskPulse.getChildren(folderPath);
    renderBreadcrumb(folderPath);
    renderBrowser("");
  } catch {
    toast("Unable to read folder");
  }
}

function renderBreadcrumb(folderPath) {
  $("breadcrumb").textContent = folderPath;
}

function renderBrowser(query) {
  const needle = query.trim().toLowerCase();
  const items = browserItems.filter((item) => item.name.toLowerCase().includes(needle));
  selectedItem = null;
  $("trashButton").disabled = true;
  $("fileRows").innerHTML = items.map((item) => `
    <div class="file-row" data-path="${escapeAttr(item.path)}" data-directory="${item.isDirectory}">
      <button><strong>${escapeHtml(item.name)}</strong></button>
      <span>${item.isDirectory ? "Folder" : (item.name.includes(".") ? item.name.split(".").pop().toUpperCase() : "File")}</span>
      <span>${item.isDirectory ? "—" : formatBytes(item.size)}</span>
      <span>${new Date(item.modified).toLocaleString()}</span>
    </div>
  `).join("") || '<div class="empty">No matching items</div>';

  document.querySelectorAll(".file-row").forEach((row) => {
    row.addEventListener("click", () => {
      document.querySelectorAll(".file-row").forEach((other) => other.classList.remove("selected"));
      row.classList.add("selected");
      selectedItem = { path: row.dataset.path, isDirectory: row.dataset.directory === "true" };
      $("trashButton").disabled = false;
    });
    row.querySelector("button").addEventListener("dblclick", async () => {
      if (row.dataset.directory === "true") await loadBrowser(row.dataset.path);
      else await window.diskPulse.openPath(row.dataset.path);
    });
    row.querySelector("button").addEventListener("contextmenu", () => window.diskPulse.showInFolder(row.dataset.path));
  });
}

async function goBack() {
  if (!folderHistory.length) return;
  const previous = folderHistory.pop();
  await loadBrowser(previous);
  folderHistory.pop();
}

async function trashSelected() {
  if (!selectedItem) return;
  const name = selectedItem.path.split(/[\\\\/]/).pop();
  const confirmed = window.confirm(`Move "${name}" to the system trash?`);
  if (!confirmed) return;
  const result = await window.diskPulse.trashPath(selectedItem.path);
  if (!result.ok) {
    toast(result.error || "Could not move item to trash");
    return;
  }
  toast(`Moved "${name}" to trash`);
  await loadBrowser(currentPath);
  if (scan) await analyze(scan.rootPath);
}

function renderLargest(query) {
  if (!scan) return;
  const needle = query.trim().toLowerCase();
  const files = scan.largestFiles.filter((file) => file.name.toLowerCase().includes(needle)).slice(0, 100);
  $("largestCount").textContent = `${files.length} files`;
  $("largestRows").innerHTML = files.map((file) => `
    <div class="file-row" style="grid-template-columns:1.4fr 2fr 120px" data-path="${escapeAttr(file.path)}">
      <button><strong>${escapeHtml(file.name)}</strong></button>
      <span class="location">${escapeHtml(file.path)}</span>
      <span>${formatBytes(file.size)}</span>
    </div>
  `).join("") || '<div class="empty">No matching files</div>';
  document.querySelectorAll("#largestRows .file-row").forEach((row) => {
    row.querySelector("button").addEventListener("dblclick", () => window.diskPulse.openPath(row.dataset.path));
  });
}

function switchView(name) {
  currentView = name;
  document.querySelectorAll(".nav-btn").forEach((button) => button.classList.toggle("active", button.dataset.view === name));
  document.querySelectorAll(".view").forEach((view) => view.classList.remove("active"));
  const titles = { overview: "Overview", files: "File browser", largest: "Largest files" };
  $("pageTitle").textContent = titles[name];
  $(`${name}View`).classList.add("active");
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[char]);
}

function escapeAttr(value) { return escapeHtml(value); }

function toast(message) {
  $("toast").textContent = message;
  $("toast").classList.add("show");
  setTimeout(() => $("toast").classList.remove("show"), 2500);
}

init();
