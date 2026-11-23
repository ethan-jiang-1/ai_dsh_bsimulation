import fs from 'node:fs';
import path from 'node:path';

/**
 * Copy one case bundle into `<runs>/case-*` through staging.
 *
 * The target becomes visible in one rename. A copy throw, a verification
 * mismatch, or a migration-record write failure removes staging and leaves the
 * target absent; the source is read-only here. `deps.cp`/`deps.rename` exist so
 * a test can force the failure paths without a permission trick or a platform
 * assumption.
 */
const EXCLUDED = new Set(['.bsim.lock', 'node_modules', '.git', 'manifest.json']);

function countTree(dir) {
  let files = 0;
  let bytes = 0;
  const walk = (current) => {
    // bizsim-lint-allow no-raw-case-fs: tree verification inside adopt staging before Change 2/3 withCaseMove
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) continue;
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) {
        files += 1;
        // bizsim-lint-allow no-raw-case-fs: byte-size verification inside adopt staging
        bytes += fs.statSync(full).size;
      }
    }
  };
  walk(dir);
  return { files, bytes };
}

/** A run bundle is self-contained: refuse any symlink before the first copy. */
function assertNoSymlinks(dir) {
  // bizsim-lint-allow no-raw-case-fs: recursive symlink scan before adopt copy
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    // bizsim-lint-allow no-raw-case-fs: recursive symlink scan before adopt copy
    const stat = fs.lstatSync(full);
    if (stat.isSymbolicLink()) {
      throw new Error(`refusing to copy a symlink: ${full}; replace it with a regular file and retry`);
    }
    if (stat.isDirectory()) assertNoSymlinks(full);
  }
}

export function copyCaseInto(source, target, deps = {}) {
  const cp = deps.cp ?? fs.cpSync;
  const rename = deps.rename ?? fs.renameSync;
  // bizsim-lint-allow no-raw-case-fs: target existence guard before Change 2/3 withCaseMove
  if (fs.existsSync(target)) throw new Error(`target already exists: ${target}`);
  assertNoSymlinks(source);

  const before = countTree(source);
  // bizsim-lint-allow no-raw-case-fs: creates isolated staging dir in runs/ before atomic rename
  const staging = fs.mkdtempSync(path.join(path.dirname(target), '.adopt-'));
  try {
    cp(source, staging, {
      recursive: true,
      filter: (src) => !EXCLUDED.has(path.basename(src)),
    });
    const after = countTree(staging);
    if (after.files !== before.files || after.bytes !== before.bytes) {
      throw new Error(`copy verification failed (${before.files}/${before.bytes} -> ${after.files}/${after.bytes}); nothing adopted`);
    }
    const auditDir = path.join(staging, 'logs');
    // bizsim-lint-allow no-raw-case-fs: creates logs dir in isolated staging before atomic rename
    fs.mkdirSync(auditDir, { recursive: true });
    // bizsim-lint-allow no-raw-case-fs: writes migration.json in isolated staging before atomic rename
    fs.writeFileSync(path.join(auditDir, 'migration.json'), `${JSON.stringify({
      schema: 1,
      migrated_from: source,
      adopted_at: new Date().toISOString(),
    }, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
    rename(staging, target);
  } catch (error) {
    // bizsim-lint-allow no-raw-case-fs: cleans up staging dir on adopt failure
    fs.rmSync(staging, { recursive: true, force: true });
    throw error;
  }
}
