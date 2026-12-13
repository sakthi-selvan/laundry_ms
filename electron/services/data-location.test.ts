import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { hasDatabase, readSavedLocation, resolveDataLocation, saveLocation } from './data-location.js';

const fresh = () => mkdtempSync(path.join(tmpdir(), 'sdls-loc-'));

describe('data folder', () => {
  it('uses the default folder when nothing was chosen', () => {
    const userData = fresh();
    expect(resolveDataLocation(userData)).toMatchObject({ dir: path.join(userData, 'data'), chosenBy: 'default', problem: null });
  });

  it('reads the folder the installer wrote (BOM, CRLF, trailing slash)', () => {
    const userData = fresh(), chosen = path.join(fresh(), 'Shop Data');
    writeFileSync(path.join(userData, 'data-location.txt'), `\uFEFF${chosen}\\\r\ninstaller\r\n`);
    expect(readSavedLocation(userData)).toEqual({ dir: chosen, chosenBy: 'installer' });
    const location = resolveDataLocation(userData);
    expect(location).toMatchObject({ dir: chosen, chosenBy: 'installer', problem: null });
    expect(location.databasePath).toBe(path.join(chosen, 'laundry-desk.sqlite'));
  });

  it('finds existing shop data in a chosen folder', () => {
    const folder = fresh();
    expect(hasDatabase(folder)).toBe(false);
    writeFileSync(path.join(folder, 'laundry-desk.sqlite'), '');
    expect(hasDatabase(folder)).toBe(true);
  });

  it('falls back to the default folder, with an explanation, when the chosen one cannot be used', () => {
    const userData = fresh(), blocker = path.join(fresh(), 'a-file');
    writeFileSync(blocker, 'not a folder');
    writeFileSync(path.join(userData, 'data-location.txt'), `${path.join(blocker, 'data')}\ninstaller\n`);
    const location = resolveDataLocation(userData);
    expect(location.dir).toBe(path.join(userData, 'data'));
    expect(location.problem).toContain('could not be used');
  });

  it('remembers a folder chosen in Settings', () => {
    const userData = fresh(), chosen = path.join(fresh(), 'moved');
    mkdirSync(chosen);
    saveLocation(userData, chosen);
    expect(resolveDataLocation(userData)).toMatchObject({ dir: chosen, chosenBy: 'settings' });
  });
});
