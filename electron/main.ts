import { app, BrowserWindow } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LaundryDatabase } from './db/database.js';
import { registerIpc, resumePendingWhatsApp } from './ipc.js';
import { WhatsAppAutomation } from './services/whatsapp-automation.js';
import { brandAsset } from './services/brand-assets.js';
// The installer is branded "Smart Dry Live Studio", which would otherwise move the data folder.
// Keep using the folder earlier installs created so existing customers and orders stay visible.
if (app.isPackaged) app.setPath('userData', path.join(app.getPath('appData'), 'Laundry Desk'));
const dir=path.dirname(fileURLToPath(import.meta.url));let db:LaundryDatabase|null=null;let automation:WhatsAppAutomation|null=null;
function createWindow(){const window=new BrowserWindow({width:1440,height:900,minWidth:1100,minHeight:700,backgroundColor:'#f5f7fb',title:'Smart Dry Live Studio',icon:brandAsset('brand/logo-mark.png'),show:false,webPreferences:{preload:path.join(dir,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});db=new LaundryDatabase();automation?.shutdown();const wa=new WhatsAppAutomation(path.join(app.getPath('userData'),'whatsapp-session'),status=>{if(!window.isDestroyed())window.webContents.send('whatsappAutomation:statusChanged',status);if(status.state==='connected')void resumePendingWhatsApp()});automation=wa;registerIpc(db,window,wa);if(db.settings().whatsappAutomationEnabled)void wa.connect();if(process.env.VITE_DEV_SERVER_URL)window.loadURL(process.env.VITE_DEV_SERVER_URL);else window.loadFile(path.join(dir,'../../dist/index.html'));window.once('ready-to-show',()=>window.show());}
app.whenReady().then(createWindow);app.on('window-all-closed',()=>{automation?.shutdown();automation=null;db?.close();if(process.platform!=='darwin')app.quit();});app.on('activate',()=>{if(BrowserWindow.getAllWindows().length===0)createWindow();});
