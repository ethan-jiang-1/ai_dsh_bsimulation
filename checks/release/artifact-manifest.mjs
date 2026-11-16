import crypto from 'node:crypto';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

/**
 * The tracked, generated companion to the manual. The tarball itself is
 * gitignored; this manifest is the clean-clone fact that lets the manual's
 * SHA-256/name/version be checked without the tarball being present. When the
 * tarball is present, the release gate hashes it against this manifest.
 *
 * `commit` names the HEAD the artifact was cut from. The pack is packed
 * deterministically from its tracked source, so the release gate can diff that
 * source against the cut commit to catch a record that lags the tree even when
 * no tarball is present (a clean clone).
 */
export function artifactManifestFor({ manifest, tarballPath, vendorTag, commit }) {
  const bytes = fs.readFileSync(tarballPath);
  return {
    format: 1,
    name: manifest.name,
    version: manifest.version,
    tarball: `${manifest.name}-${manifest.version}.tgz`,
    bytes: bytes.length,
    sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
    baseline: vendorTag,
    ...(commit ? { commit } : {}),
  };
}

export function artifactManifestProblems({ manifest, artifact, manualText }) {
  const errors = [];
  if (!artifact || typeof artifact !== 'object' || Array.isArray(artifact)) {
    return ['artifact manifest is not an object'];
  }
  if (artifact.format !== 1) errors.push(`artifact manifest format is ${artifact.format}, expected 1`);
  if (artifact.name !== manifest.name) {
    errors.push(`artifact manifest name ${JSON.stringify(artifact.name)} != ${manifest.name}`);
  }
  if (artifact.version !== manifest.version) {
    errors.push(`artifact manifest version ${JSON.stringify(artifact.version)} != ${manifest.version}`);
  }
  const expectedTarball = `${manifest.name}-${manifest.version}.tgz`;
  if (artifact.tarball !== expectedTarball) {
    errors.push(`artifact manifest tarball ${JSON.stringify(artifact.tarball)} != ${expectedTarball}`);
  }
  if (!/^[0-9a-f]{64}$/.test(String(artifact.sha256 ?? ''))) {
    errors.push('artifact manifest sha256 is missing or malformed');
  }
  if (!Number.isInteger(artifact.bytes) || artifact.bytes <= 0) {
    errors.push('artifact manifest bytes is missing or not a positive integer');
  }
  if (artifact.commit !== undefined && !/^[0-9a-f]{40}$/.test(String(artifact.commit))) {
    errors.push('artifact manifest commit is malformed; rerun pnpm export-dist');
  }
  if (typeof manualText === 'string') {
    const version = /^\| 版本 \| `?([^`|\n]+?)`? \|$/m.exec(manualText)?.[1]?.trim();
    if (version !== manifest.version) {
      errors.push(`manual 版本 row says ${version ?? 'nothing'}, package.json says ${manifest.version}; rerun pnpm export-dist`);
    }
    const tarball = /^\| 安装包 \| `([^`]+)`/m.exec(manualText)?.[1]?.trim();
    if (tarball !== expectedTarball) {
      errors.push(`manual 安装包 row says ${tarball ?? 'nothing'}, expected ${expectedTarball}`);
    }
    const digest = /^\| SHA-256 \| `([0-9a-f]{64})`/m.exec(manualText)?.[1]?.trim();
    if (!digest) {
      errors.push('manual SHA-256 row is missing; rerun pnpm export-dist');
    } else if (digest !== artifact.sha256) {
      errors.push(`manual SHA-256 row says ${digest}, artifact manifest says ${artifact.sha256 ?? 'nothing'}; rerun pnpm export-dist`);
    }
    if (artifact.baseline) {
      const baseline = /^\| 验证基线 \| DSH `([^`|]+)`/m.exec(manualText)?.[1]?.trim();
      if (baseline !== artifact.baseline) {
        errors.push(`manual 验证基线 row says ${baseline ?? 'nothing'}, artifact manifest says ${artifact.baseline}; rerun pnpm export-dist`);
      }
    }
  }
  return errors;
}

/**
 * The clean-clone lag gate. The record names the commit it was cut from; if the
 * pack's tracked source has moved past that cut, the recorded SHA-256 describes
 * a stale tree (the tarball is gitignored, so a clean clone cannot hash it).
 * `packSourceChanged` is computed by the caller from
 * `git diff --quiet <commit> -- packages/bizsim-pack`. Pure: no git, no fs.
 * A record that predates the cut-commit field is skipped, not failed.
 */
export function artifactSourceLagProblems({ artifactCommit, packSourceChanged }) {
  if (!artifactCommit) return [];
  if (!packSourceChanged) return [];
  return [
    `artifact record was cut at ${artifactCommit} but packages/bizsim-pack source changed since; `
    + 'the tracked SHA-256 no longer describes this tree — run pnpm export-dist',
  ];
}

/**
 * Whether the pack's tracked source has moved past `commit` (committed or
 * uncommitted changes), or carries untracked files that `pnpm pack` would still
 * include. Both callers — the release gate and the live test — share this so
 * the gate and the test can never disagree about what "drifted" means.
 * Returns `{ drift: string[] }`: one line per finding, empty when aligned.
 */
export function packDriftedPastCommit(root, commit) {
  const drift = [];
  const run = (args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    run(['diff', '--quiet', commit, '--', 'packages/bizsim-pack']);
  } catch (error) {
    if (error.status !== 1) throw error;
    drift.push('committed pack source changed since the cut');
  }
  const dirty = run(['-c', 'core.quotePath=false', 'status', '--porcelain', '--', 'packages/bizsim-pack']).trim();
  if (dirty !== '') drift.push(`pack tree is dirty against HEAD:\n${dirty}`);
  return drift;
}
