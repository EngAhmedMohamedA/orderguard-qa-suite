// Picks the shop profile from SHOP_PROFILE, else from "config.profile" in package.json (default: eshop). A profile file that is not shipped in a
// download simply cannot be selected there.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

function packageProfile() {
  try {
    return JSON.parse(readFileSync(path.join(here, '..', '..', 'package.json'), 'utf8')).config?.profile;
  } catch {
    return undefined;
  }
}

export async function loadProfile(name = process.env.SHOP_PROFILE || packageProfile() || 'eshop') {
  if (!/^[a-z0-9-]+$/.test(name) || !existsSync(path.join(here, `${name}.js`))) {
    throw new Error(`Unknown SHOP_PROFILE "${name}"`);
  }
  const mod = await import(`./${name}.js`);
  return mod.default();
}
