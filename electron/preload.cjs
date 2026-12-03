const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("fleeDesktop", {
  pickFolder: () => ipcRenderer.invoke("flee:pickFolder"),
  listFiles: (dirPath) => ipcRenderer.invoke("flee:listFiles", dirPath),
  readFile: (filePath) => ipcRenderer.invoke("flee:readFile", filePath),
  writeFile: (filePath, content) => ipcRenderer.invoke("flee:writeFile", filePath, content),
  runCommand: (cwd, command) => ipcRenderer.invoke("flee:runCommand", cwd, command)
});
