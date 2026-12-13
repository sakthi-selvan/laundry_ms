import { accessSync, constants, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Where the shop data (database, logo, logs) lives.
 *
 * The installer asks for a folder and writes it to `data-location.txt` in the app's own settings
 * folder. If that file is missing, empty or points somewhere unusable, the default folder is used,
 * so the app always starts.
 */
export const LOCATION_FILE = 'data-location.txt';
export const DATABASE_FILE = 'laundry-desk.sqlite';

export interface DataLocation {
  /** Folder holding laundry-desk.sqlite. */
  dir: string;
  databasePath: string;
  /** installer/settings: chosen by the person; default: nothing chosen. */
  chosenBy: 'installer' | 'settings' | 'default';
  /** Set when the chosen folder could not be used and the default was used instead. */
  problem: string | null;
}

export const defaultDataDir = (userData: string) => path.join(userData, 'data');

/** Reads the saved folder: tolerates a BOM, quotes, a trailing newline or slash (the installer writes plain text). */
export function readSavedLocation(userData: string): { dir: string; chosenBy: 'installer' | 'settings' } | null {
  const file = path.join(userData, LOCATION_FILE);
  if (!existsSync(file)) return null;
  const lines = readFileSync(file, 'utf8').replace(/^﻿/, '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const dir = (lines[0] ?? '').replace(/^"|"$/g, '').replace(/[\\/]+$/, '');
  if (!dir) return null;
  return { dir, chosenBy: lines[1] === 'settings' ? 'settings' : 'installer' };
}

export function saveLocation(userData: string, dir: string) {
  mkdirSync(userData, { recursive: true });
  writeFileSync(path.join(userData, LOCATION_FILE), `${dir}\nsettings\n`, 'utf8');
}

/** Throws a readable error if the folder cannot be created or written to. */
export function checkWritable(dir: string) {
  if (!path.isAbsolute(dir)) throw new Error(`"${dir}" is not a full folder path`);
  try { mkdirSync(dir, { recursive: true }); } catch (error) { throw new Error(`Cannot create the folder ${dir}: ${(error as Error).message}`); }
  const probe = path.join(dir, `.write-test-${process.pid}`);
  try { writeFileSync(probe, 'ok'); rmSync(probe, { force: true }); accessSync(dir, constants.W_OK); }
  catch (error) { throw new Error(`Cannot save files in ${dir} (${(error as Error).message}). Choose a folder you can write to.`); }
}

export function resolveDataLocation(userData: string): DataLocation {
  const fallback = defaultDataDir(userData);
  const saved = readSavedLocation(userData);
  if (saved && path.resolve(saved.dir) !== path.resolve(fallback)) {
    try {
      checkWritable(saved.dir);
      return { dir: saved.dir, databasePath: path.join(saved.dir, DATABASE_FILE), chosenBy: saved.chosenBy, problem: null };
    } catch (error) {
      checkWritable(fallback);
      return { dir: fallback, databasePath: path.join(fallback, DATABASE_FILE), chosenBy: 'default', problem: `The data folder ${saved.dir} could not be used, so the app is using ${fallback}. ${(error as Error).message}` };
    }
  }
  checkWritable(fallback);
  return { dir: fallback, databasePath: path.join(fallback, DATABASE_FILE), chosenBy: saved ? saved.chosenBy : 'default', problem: null };
}

/** Whether a folder already holds shop data. */
export const hasDatabase = (dir: string) => existsSync(path.join(dir, DATABASE_FILE));
