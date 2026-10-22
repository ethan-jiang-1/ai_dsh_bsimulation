import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function packRoot() {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
}

export function templateDir() {
  return path.join(packRoot(), 'workspace/templates/run');
}
