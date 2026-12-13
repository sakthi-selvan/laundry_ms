import { app, BrowserWindow, dialog, shell } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LaundryDatabase } from './db/database.js';
import { registerIpc, resumePendingWhatsApp } from './ipc.js';
import { WhatsAppAutomation } from './services/whatsapp-automation.js';
import { brandAsset } from './services/brand-assets.js';
import { defaultDataDir, resolveDataLocation, type DataLocation } from './services/data-location.js';
import { describeError, initErrorLog, logError } from './services/error-log.js';

// The installer is branded "Smart Dry Live Studio", which would otherwise move the data folder.
// Keep using the folder earlier installs created so existing customers and orders stay visible.
if (app.isPackaged) app.setPath('userData', path.join(app.getPath('appData'), 'Laundry Desk'));
const dir = path.dirname(fileURLToPath(import.meta.url));
let db: LaundryDatabase | null = null;
let automation: WhatsAppAutomation | null = null;
let mainWindow: BrowserWindow | null = null;

/** Anything that slips through is logged and shown to the person instead of crashing the app. */
function reportToWindow(message: string) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('app:error', message);
}
process.on('uncaughtException', error => { logError('Unexpected error', error); reportToWindow(error instanceof Error ? error.message : String(error)); });
process.on('unhandledRejection', reason => { logError('Unhandled promise', reason); reportToWindow(reason instanceof Error ? reason.message : String(reason)); });

/** Opens the database; if it cannot be opened, explains why and lets the person open the folder or quit. */
async function openDatabase(location: DataLocation): Promise<LaundryDatabase | null> {
  for (;;) {
    try { return new LaundryDatabase(location.databasePath); }
    catch (error) {
      logError('Opening the database', error);
      const busy = /locked|busy/i.test(String((error as Error)?.message));
      const choice = await dialog.showMessageBox({
        type: 'error', title: 'Smart Dry Live Studio', buttons: ['Try again', 'Open data folder', 'Quit'], defaultId: 0, cancelId: 2,
        message: busy ? 'The shop database is being used by another program.' : 'The shop database could not be opened.',
        detail: `${busy ? 'Close any other Smart Dry Live Studio window (or backup/sync program using the file), then click Try again.' : 'The file may be damaged or the folder may not be available (for example an unplugged drive). Restore a backup from Settings once the app opens, or contact support.'}\n\nDatabase: ${location.databasePath}\n\n${(error as Error)?.message ?? describeError(error)}`,
      });
      if (choice.response === 1) { await shell.openPath(location.dir); continue; }
      if (choice.response === 2) return null;
    }
  }
}

async function createWindow() {
  let location: DataLocation;
  try { location = resolveDataLocation(app.getPath('userData')); }
  catch (error) {
    logError('Data folder', error);
    dialog.showErrorBox('Smart Dry Live Studio', `The data folder cannot be used.\n\n${(error as Error).message}\n\nDefault folder: ${defaultDataDir(app.getPath('userData'))}`);
    app.quit(); return;
  }
  initErrorLog(location.dir);
  if (location.problem) logError('Data folder', location.problem);
  db = await openDatabase(location);
  if (!db) { app.quit(); return; }

  const window = new BrowserWindow({ width: 1440, height: 900, minWidth: 1100, minHeight: 700, backgroundColor: '#f5f7fb', title: 'Smart Dry Live Studio', icon: brandAsset('brand/logo-mark.png'), show: false, webPreferences: { preload: path.join(dir, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  mainWindow = window;
  automation?.shutdown();
  const wa = new WhatsAppAutomation(path.join(app.getPath('userData'), 'whatsapp-session'), status => {
    if (!window.isDestroyed()) window.webContents.send('whatsappAutomation:statusChanged', status);
    if (status.state === 'connected') void resumePendingWhatsApp().catch(error => logError('Sending queued WhatsApp messages', error));
    if (status.state === 'error') logError('WhatsApp', status.message);
  });
  automation = wa;
  registerIpc(db, window, wa, location);
  if (db.settings().whatsappAutomationEnabled) void wa.connect().catch(error => logError('WhatsApp connect', error));

  // The page crashed or froze: log it and offer to reload instead of leaving a blank window.
  window.webContents.on('render-process-gone', async (_event, details) => {
    logError('Screen stopped', `${details.reason} (exit code ${details.exitCode})`);
    if (details.reason === 'clean-exit' || window.isDestroyed()) return;
    const choice = await dialog.showMessageBox(window, { type: 'error', buttons: ['Reload', 'Quit'], defaultId: 0, cancelId: 1, title: 'Smart Dry Live Studio', message: 'The screen stopped working.', detail: 'Your saved data is safe. Click Reload to continue.' });
    if (choice.response === 0) window.reload(); else app.quit();
  });
  window.on('unresponsive', () => logError('Screen not responding', 'The window stopped responding'));
  window.webContents.on('did-fail-load', (_event, code, description) => logError('Loading the screen', `${code} ${description}`));

  window.once('ready-to-show', () => window.show());
  try {
    if (process.env.VITE_DEV_SERVER_URL) await window.loadURL(process.env.VITE_DEV_SERVER_URL);
    else await window.loadFile(path.join(dir, '../../dist/index.html'));
  } catch (error) { logError('Loading the screen', error); }
  if (!window.isDestroyed() && !window.isVisible()) window.show();
}

app.whenReady().then(createWindow).catch(error => { logError('Starting the app', error); dialog.showErrorBox('Smart Dry Live Studio', `The app could not start.\n\n${describeError(error)}`); app.quit(); });
app.on('window-all-closed', () => { automation?.shutdown(); automation = null; try { db?.close(); } catch (error) { logError('Closing the database', error); } db = null; if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) void createWindow(); });
