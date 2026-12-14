const { app, BrowserWindow, ipcMain, safeStorage } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { autoUpdater } = require('electron-updater');

const isDevelopment = !app.isPackaged;
const REMEMBER_SESSION_KEY = 'ecole-jennate-remember-session';
const REMEMBERED_PASSWORDS_KEY = 'ecole-jennate-saved-passwords';
const AUTH_STORAGE_FILE = 'auth-storage.json';
const UPDATE_CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;

let authStorageValues = null;
let authStorageWriteQueue = Promise.resolve();
let updateCheckTimer = null;
let updateCheckInProgress = false;
let installStarted = false;

function assertTrustedStorageRequest(event) {
  const senderUrl = event.senderFrame?.url || '';
  const trusted = isDevelopment
    ? senderUrl.startsWith('http://127.0.0.1:5173/')
    : senderUrl.startsWith('file://');

  if (!trusted) throw new Error('Source de stockage non autorisée.');
}

function assertAuthStorageKey(key) {
  if (
    typeof key !== 'string' ||
    key.length > 256 ||
    (key !== REMEMBER_SESSION_KEY &&
      key !== REMEMBERED_PASSWORDS_KEY &&
      !key.startsWith('sb-'))
  ) {
    throw new Error('Clé de stockage invalide.');
  }
}

async function loadAuthStorage() {
  if (authStorageValues) return authStorageValues;

  try {
    const filePath = path.join(app.getPath('userData'), AUTH_STORAGE_FILE);
    const saved = JSON.parse(await fs.readFile(filePath, 'utf8'));

    if (saved.encrypted && safeStorage.isEncryptionAvailable()) {
      const decrypted = safeStorage.decryptString(Buffer.from(saved.payload, 'base64'));
      authStorageValues = JSON.parse(decrypted);
    } else {
      authStorageValues = {};
    }
  } catch {
    authStorageValues = {};
  }

  return authStorageValues;
}

function saveAuthStorage(update) {
  const operation = authStorageWriteQueue.then(async () => {
    const values = { ...(await loadAuthStorage()) };
    update(values);

    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error('Le stockage sécurisé de Windows est indisponible.');
    }

    const filePath = path.join(app.getPath('userData'), AUTH_STORAGE_FILE);
    await fs.mkdir(path.dirname(filePath), { recursive: true });

    const saved = {
      encrypted: true,
      payload: safeStorage.encryptString(JSON.stringify(values)).toString('base64'),
    };

    await fs.writeFile(filePath, JSON.stringify(saved), 'utf8');
    authStorageValues = values;
  });

  authStorageWriteQueue = operation.catch(() => {});
  return operation;
}

ipcMain.handle('ecole-jennate-auth-storage:get', async (event, key) => {
  assertTrustedStorageRequest(event);
  assertAuthStorageKey(key);
  await authStorageWriteQueue;
  const values = await loadAuthStorage();
  return typeof values[key] === 'string' ? values[key] : null;
});

ipcMain.handle('ecole-jennate-auth-storage:set', async (event, key, value) => {
  assertTrustedStorageRequest(event);
  assertAuthStorageKey(key);
  if (typeof value !== 'string' || value.length > 1_000_000) {
    throw new Error('Valeur de stockage invalide.');
  }
  await saveAuthStorage((values) => { values[key] = value; });
});

ipcMain.handle('ecole-jennate-auth-storage:remove', async (event, key) => {
  assertTrustedStorageRequest(event);
  assertAuthStorageKey(key);
  await saveAuthStorage((values) => { delete values[key]; });
});

function configureAutoUpdates() {
  if (isDevelopment || process.platform !== 'win32') return;

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.allowDowngrade = false;
  autoUpdater.allowPrerelease = false;

  autoUpdater.on('error', (error) => {
    console.error('[AutoUpdate] Erreur:', error?.message || error);
    updateCheckInProgress = false;
  });

  autoUpdater.on('checking-for-update', () => {
    console.log('[AutoUpdate] Vérification des mises à jour...');
  });

  autoUpdater.on('update-available', (info) => {
    console.log(`[AutoUpdate] Version ${info.version} disponible. Téléchargement...`);
  });

  autoUpdater.on('update-not-available', (info) => {
    console.log(`[AutoUpdate] Application à jour (${info.version}).`);
    updateCheckInProgress = false;
  });

  autoUpdater.on('download-progress', (progress) => {
    console.log(`[AutoUpdate] Téléchargement: ${Math.round(progress.percent)}%`);
  });

  autoUpdater.on('update-downloaded', (info) => {
    console.log(`[AutoUpdate] Version ${info.version} téléchargée. Installation...`);
    updateCheckInProgress = false;

    if (installStarted) return;
    installStarted = true;

    // Quitte et installe la version téléchargée, puis relance l'application.
    setTimeout(() => autoUpdater.quitAndInstall(false, true), 1500);
  });

  const checkForUpdates = async () => {
    if (!app.isReady() || updateCheckInProgress || installStarted) return;

    updateCheckInProgress = true;
    try {
      await autoUpdater.checkForUpdates();
    } catch (error) {
      updateCheckInProgress = false;
      console.error('[AutoUpdate] Vérification impossible:', error?.message || error);
    }
  };

  // Première vérification après le démarrage, puis toutes les 4 heures.
  setTimeout(checkForUpdates, 8000);
  updateCheckTimer = setInterval(checkForUpdates, UPDATE_CHECK_INTERVAL_MS);
}

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    title: 'École Jennate',
    backgroundColor: '#111827',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  mainWindow.once('ready-to-show', () => mainWindow.show());

  if (isDevelopment) {
    mainWindow.loadURL('http://127.0.0.1:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

app.whenReady().then(() => {
  createWindow();
  configureAutoUpdates();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', () => {
  if (updateCheckTimer) clearInterval(updateCheckTimer);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
