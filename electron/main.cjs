const { app, BrowserWindow, dialog, ipcMain, shell } = require("electron");
const path = require("node:path");
const fs = require("node:fs/promises");
const { exec } = require("node:child_process");

function createWindow() {
  const win = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 860,
    minHeight: 600,
    title: "FLEE AI",
    icon: path.join(__dirname, "../build/icon.png"),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  // Open external links in the user's real browser (Chrome/Edge)
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  win.loadFile(path.join(__dirname, "../dist/index.html"));
}

// Local Claude Code-style workspace IPC handlers
ipcMain.handle("flee:pickFolder", async () => {
  const res = await dialog.showOpenDialog({ properties: ["openDirectory"] });
  return res.canceled ? null : res.filePaths[0];
});

ipcMain.handle("flee:listFiles", async (_, dirPath) => {
  const entries = await fs.readdir(dirPath, { withFileTypes: true });
  return entries
    .filter((e) => !["node_modules", ".git", "dist", "release"].includes(e.name))
    .map((e) => (e.isDirectory() ? `${e.name}/` : e.name));
});

ipcMain.handle("flee:readFile", async (_, filePath) => {
  return fs.readFile(filePath, "utf-8");
});

ipcMain.handle("flee:writeFile", async (_, filePath, content) => {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, content, "utf-8");
  return true;
});

ipcMain.handle("flee:runCommand", async (_, cwd, command) => {
  return new Promise((resolve) => {
    exec(command, { cwd, timeout: 30_000 }, (err, stdout, stderr) => {
      resolve({ code: err ? err.code || 1 : 0, stdout, stderr });
    });
  });
});

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
