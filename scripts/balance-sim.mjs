import { build } from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmpOut = path.join(os.tmpdir(), 'ghandek_balance_sim.mjs');

await build({
  entryPoints: [path.resolve('scripts/balance-sim-entry.ts')],
  outfile: tmpOut,
  bundle: true,
  platform: 'node',
  format: 'esm',
  logLevel: 'silent',
});

await import(`file://${tmpOut.replace(/\\/g, '/')}`);
try {
  fs.unlinkSync(tmpOut);
} catch {
  // ignore
}
