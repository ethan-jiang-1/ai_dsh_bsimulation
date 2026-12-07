#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const self = import.meta.url.startsWith('file:') ? fileURLToPath(import.meta.url) : null;
const useBuilt = process.env.BSIM_CLI_FORCE_LIB === '1'
  || (self !== null && (
    self.includes(`${path.sep}node_modules${path.sep}`)
    || !fs.existsSync(path.join(path.dirname(self), 'cli-main.ts'))
  ));
const builtSpecifier = ['..', '..', 'lib', 'bsim-cli.js'].join('/');
const { COMMANDS, main } = useBuilt
  ? await import(builtSpecifier)
  : await import('./cli-main.ts');
export { COMMANDS, main };

function isDirectEntry() {
  if (!self || !process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(self);
  } catch {
    return path.resolve(process.argv[1]) === path.resolve(self);
  }
}

if (isDirectEntry()) {
  main().then((code) => {
    process.exitCode = code;
  }).catch((error) => {
    process.stderr.write(`bsim: ${error.message}\n`);
    process.exitCode = 2;
  });
}
