import { execFileSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

// Compile main + preload before starting Electron
execFileSync(process.execPath, [path.join(__dirname, 'build-electron.mjs')], {
  stdio: 'inherit',
});

const electronBinary = require('electron');
const child = spawn(String(electronBinary), [path.join(rootDir, 'dist-electron', 'main.cjs')], {
  cwd: rootDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    ELECTRON_START_URL: 'http://127.0.0.1:3000',
  },
});

child.on('exit', (code) => {
  process.exit(code ?? 0);
});
