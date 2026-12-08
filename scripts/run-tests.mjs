import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'esbuild';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'opentranscribe-tests-'));
const outfile = path.join(tmpDir, 'core.test.mjs');

try {
  await build({
    entryPoints: ['src/lib/core.test.ts'],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile,
  });

  const result = spawnSync(process.execPath, ['--test', outfile], {
    stdio: 'inherit',
  });
  process.exitCode = result.status ?? 1;
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
