/**
 * The handoff verdict (L2 诊断 D2/D9): one command that answers "is this tree
 * the thing I can hand to a receiver, and exactly which bytes do they install?".
 *
 * The four-tuple a receiver needs is (commit, tarball, sha256, host range). The
 * tarball is gitignored, so this module never assumes it is present: a clean
 * clone gets a warning, not a failure. The failure it exists for is the silent
 * one — a handoff whose manual/manifest describe an older pack than the tree,
 * so the receiver installs bytes nobody can reproduce.
 *
 * Pure: the caller supplies the parsed files, the tarball hash (or null), the
 * git drift findings, and the committed HEAD. `tools/release/handoff.mjs` is the
 * only caller that touches fs/git.
 */
import { artifactManifestProblems } from './artifact-manifest.mjs';

const SHA = /^[0-9a-f]{64}$/;
const COMMIT = /^[0-9a-f]{40}$/;

/**
 * @param {object} input
 * @param {object} input.manifest      pack package.json (name, version, engines.dsh)
 * @param {object|null} input.artifact checks/release/artifact-manifest.json
 * @param {string|null} input.manualText _dist/安装手册.md, null when absent
 * @param {{name: string, bytes: number, sha256: string}|null} input.tarball
 * @param {string[]} input.drift       findings from packDriftedPastCommit (empty = aligned)
 * @param {string} input.vendorTag     vendor/MANIFEST.json tag, e.g. dsh-v0.2.1-rc.5
 * @param {string} input.vendorCommit  vendor/MANIFEST.json commit
 * @param {string} input.head          git rev-parse HEAD
 * @param {boolean} [input.git]        false when the tree has no history (a shipped tarball)
 * @param {boolean} [input.dirty]      true when `git status --porcelain` is non-empty
 * @param {string[]} [input.extraTarballs] other *.tgz names found in _dist
 * @returns {{ok: boolean, errors: string[], warnings: string[], facts: object}}
 */
export function handoffReport({
  manifest,
  artifact,
  manualText,
  tarball,
  drift = [],
  vendorTag,
  vendorCommit,
  head,
  git = true,
  dirty = false,
  extraTarballs = [],
}) {
  const errors = [];
  const warnings = [];
  const expectedTarball = `${manifest?.name}-${manifest?.version}.tgz`;
  const enginesDsh = manifest?.engines?.dsh;

  if (!manifest || typeof manifest !== 'object') {
    errors.push('packages/bizsim-pack/package.json is missing or unreadable: there is no pack to hand off');
  } else if (!artifact || typeof artifact !== 'object') {
    errors.push('checks/release/artifact-manifest.json is missing or unreadable; run pnpm export-dist');
  } else {
    errors.push(...artifactManifestProblems({ manifest, artifact, manualText: manualText ?? undefined }));
    if (!COMMIT.test(String(artifact.commit ?? ''))) {
      errors.push('artifact manifest does not name its cut commit; run pnpm export-dist');
    }
    if (!SHA.test(String(artifact.sha256 ?? ''))) {
      errors.push('artifact manifest sha256 is missing or malformed; run pnpm export-dist');
    }
  }

  if (!git) {
    warnings.push('no git history: cannot prove the tree still matches the cut commit (a shipped tarball is not a clone)');
  } else {
    if (!head || !COMMIT.test(String(head))) errors.push(`git HEAD is not a commit: ${head}`);
    for (const finding of drift) {
      errors.push(`${finding} — run pnpm export-dist, then commit the regenerated manual and artifact manifest`);
    }
    if (dirty) warnings.push('packages/bizsim-pack is dirty: commit or stash it before you hand off, or the receiver cannot reproduce the cut');
  }

  if (typeof enginesDsh !== 'string' || enginesDsh.trim() === '') {
    errors.push('engines.dsh is missing; the receiver cannot tell which host this cut was tested on');
  } else if (vendorTag) {
    const hostVersion = String(vendorTag).replace(/^dsh-v/, '');
    if (!enginesDsh.includes(hostVersion)) {
      errors.push(`engines.dsh ${JSON.stringify(enginesDsh)} does not include the pinned host ${hostVersion}`);
    }
    if (!/<\s*\d/.test(enginesDsh)) {
      errors.push(`engines.dsh ${JSON.stringify(enginesDsh)} declares no tested upper bound`);
    }
  }

  if (artifact && vendorTag && artifact.baseline && artifact.baseline !== vendorTag) {
    errors.push(`artifact manifest baseline ${JSON.stringify(artifact.baseline)} != vendor/MANIFEST.json ${JSON.stringify(vendorTag)}; rerun pnpm export-dist`);
  }

  if (tarball && artifact) {
    if (tarball.name !== expectedTarball) {
      errors.push(`tarball ${JSON.stringify(tarball.name)} != expected ${JSON.stringify(expectedTarball)}`);
    }
    if (tarball.sha256 !== artifact.sha256) {
      errors.push(`${tarball.name} hashes to ${tarball.sha256}, artifact manifest says ${artifact.sha256}; rebuild with pnpm export-dist`);
    }
    if (Number.isInteger(artifact.bytes) && tarball.bytes !== artifact.bytes) {
      errors.push(`${tarball.name} is ${tarball.bytes} bytes, artifact manifest says ${artifact.bytes}; rebuild with pnpm export-dist`);
    }
  } else if (!tarball) {
    warnings.push(`_dist/${expectedTarball} is absent (gitignored): the clean-clone checks still pass, but a receiver needs the bytes — run pnpm export-dist or attach the file`);
  }

  for (const name of extraTarballs.filter((entry) => entry !== expectedTarball)) {
    warnings.push(`_dist/${name} belongs to another version; one version, one tarball`);
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    facts: {
      commit: head ?? null,
      cut: artifact?.commit ?? null,
      tarball: expectedTarball,
      sha256: artifact?.sha256 ?? null,
      bytes: artifact?.bytes ?? null,
      enginesDsh: enginesDsh ?? null,
      baseline: artifact?.baseline ?? null,
      vendorCommit: vendorCommit ?? null,
      host: vendorTag ?? null,
    },
  };
}
