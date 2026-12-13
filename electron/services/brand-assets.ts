import { existsSync } from 'node:fs';
import path from 'node:path';
import type { ShopSettings } from '../../shared/types.js';

/** Finds a file shipped under build/ in development (project root) and in the packaged app (inside app.asar). */
export function brandAsset(relative: string) {
  const root = process.resourcesPath || '';
  return [path.join(process.cwd(), 'build', relative), path.join(root, 'app.asar', 'build', relative), path.join(root, 'build', relative)].find(existsSync);
}

/** The logo printed on receipts and exports: the shop's own upload if it still exists, otherwise the built-in brand mark. */
export function logoPathFor(settings: Pick<ShopSettings, 'companyLogoPath'>) {
  if (settings.companyLogoPath && existsSync(settings.companyLogoPath)) return settings.companyLogoPath;
  return brandAsset('brand/logo-mark.png') ?? '';
}
