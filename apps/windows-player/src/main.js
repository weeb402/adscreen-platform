const { app, BrowserWindow, globalShortcut, Menu, ipcMain } = require("electron");
const path = require("path");

let mainWindow = null;
let isKioskLocked = false;

// Default server target: localhost for local dev/testing or production URL via ENV
const DEFAULT_TARGET = process.env.ADSCREEN_SERVER_URL || "http://localhost:3000";
const PLAYER_ROUTE = `${DEFAULT_TARGET}/player`;

function createPlayerWindow() {
  mainWindow = new BrowserWindow({
    width: 1920,
    height: 1080,
    fullscreen: true,
    kiosk: false, // can be toggled by server kiosk lock command
    autoHideMenuBar: true,
    title: "AdScreen Standee Player",
    backgroundColor: "#000000",
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
      sandbox: true,
    },
  });

  // Remove default menus completely (no File, Edit, View, Window)
  Menu.setApplicationMenu(null);
  mainWindow.setMenuBarVisibility(false);

  // Load the dedicated standee player route only
  mainWindow.loadURL(PLAYER_ROUTE);

  mainWindow.once("ready-to-show", () => {
    mainWindow.show();
    mainWindow.focus();
  });

  // ========================================================
  // SECURITY & NAVIGATION LOCKDOWN (Bug 1 - Requirement 4)
  // Disable external navigation & marketing site browsing
  // ========================================================
  mainWindow.webContents.on("will-navigate", (event, url) => {
    try {
      const targetUrl = new URL(url);
      const allowedOrigin = new URL(DEFAULT_TARGET).origin;
      // Strictly only allow /player paths on the designated origin
      if (targetUrl.origin !== allowedOrigin || !targetUrl.pathname.startsWith("/player")) {
        event.preventDefault();
        console.warn(`[AdScreen Security] Blocked unauthorized navigation to: ${url}`);
      }
    } catch (e) {
      event.preventDefault();
    }
  });

  // Deny all popup windows / target="_blank"
  mainWindow.webContents.setWindowOpenHandler(() => {
    return { action: "deny" };
  });

  // ========================================================
  // OFFLINE & AUTO-RETRY RESILIENCE
  // ========================================================
  mainWindow.webContents.on("did-fail-load", (event, errorCode, errorDescription) => {
    console.warn(`[AdScreen Player] Connection issue (${errorCode}: ${errorDescription}). Retrying in 4s...`);
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.loadURL(PLAYER_ROUTE);
      }
    }, 4000);
  });

  // Prevent closing when in active Kiosk Lock mode
  mainWindow.on("close", (event) => {
    if (isKioskLocked) {
      event.preventDefault();
      console.log("[AdScreen] Window close prevented: Device is in LOCKED kiosk mode.");
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

// Single Instance Lock: Ensure only 1 instance of player runs at a time
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    createPlayerWindow();

    // Register F11 to toggle fullscreen
    globalShortcut.register("F11", () => {
      if (mainWindow && !isKioskLocked) {
        mainWindow.setFullScreen(!mainWindow.isFullScreen());
      }
    });

    // Register Emergency Kiosk Toggle (Ctrl+Shift+K)
    globalShortcut.register("CommandOrControl+Shift+K", () => {
      if (mainWindow) {
        isKioskLocked = !isKioskLocked;
        mainWindow.setKiosk(isKioskLocked);
        mainWindow.setAlwaysOnTop(isKioskLocked, "screen-saver");
        console.log(`[AdScreen] Kiosk mode toggled: ${isKioskLocked ? "LOCKED" : "UNLOCKED"}`);
      }
    });

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createPlayerWindow();
      }
    });
  });

  app.on("will-quit", () => {
    globalShortcut.unregisterAll();
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
      app.quit();
    }
  });
}
