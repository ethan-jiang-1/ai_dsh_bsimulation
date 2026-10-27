import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const URL_PATHNAME_AFTER_IMPORT_META = new RegExp('new URL\\([^)]*import\\.meta\\.url[^)]*\\)\\.pathname');

/**
 * A URL built from `import.meta.url` must not be resolved through its
 * `pathname`: on Windows it returns `/C:/...`, and a path with spaces is
 * percent-encoded. Test and probe roots must use `fileURLToPath`; this catches
 * the pattern at the source level, where a unit test cannot see it.
 */
test('test, check, and probe roots do not use URL.pathname', () => {
  const failures = [];
  const walk = (rel) => {
    for (const entry of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
      const child = path.join(rel, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules') walk(child);
      } else if (/\.(mjs|js)$/.test(entry.name)) {
        const text = fs.readFileSync(path.join(root, child), 'utf8');
        if (URL_PATHNAME_AFTER_IMPORT_META.test(text)) failures.push(child);
      }
    }
  };
  for (const rel of ['tests', 'checks', 'probes']) walk(rel);
  assert.deepEqual(failures, [], `URL.pathname roots break on Windows or a path with spaces:\n${failures.join('\n')}`);
});
