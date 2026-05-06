const { app, BrowserWindow } = require("electron");
const { spawn } = require("child_process");

let mainWindow;
let serverProcess;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    title: "Sistema ADPI"
  });

  mainWindow.loadURL("http://localhost:3000");
}

app.whenReady().then(() => {
  serverProcess = spawn("node", ["server.js"], { shell: true });

  setTimeout(() => {
    createWindow();
  }, 2000);
});

app.on("window-all-closed", () => {
  if (serverProcess) serverProcess.kill();
  if (process.platform !== "darwin") app.quit();
});