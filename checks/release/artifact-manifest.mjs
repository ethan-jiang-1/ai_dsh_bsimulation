import crypto from 'node:crypto';
import fs from 'node:fs';

/**
 * The tracked, generated companion to the manual. The tarball itself is
 * gitignored; this manifest is the clean-clone fact that lets the manual's
 * SHA-256/name/version be checked without the tarball being present. When the
 * tarball is present, the release gate hashes it against this manifest.
 */
export function artifactManifestFor({ manifest, tarballPath, vendorTag }) {
  const bytes = fs.readFileSync(tarballPath);
  return {
    format: 1,
    name: manifest.name,
    version: manifest.version,
    tarball: `${manifest.name}-${manifest.version}.tgz`,
    bytes: bytes.length,
    sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
    baseline: vendorTag,
  };
}

export function artifactManifestProblems({ manifest, artifact, manualText }) {
  const errors = [];
  if (!artifact || typeof artifact !== 'object' || Array.isArray(artifact)) {
    return ['artifact manifest is not an object'];
  }
  if (artifact.format !== 1) errors.push(`artifact manifest format is ${JSON.stringify(artifact.format)}, expected 1`);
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
