import fs from 'node:fs';
import path from 'node:path';
import { globFiles } from './lib.mjs';

/**
 * Every published package states what its tests cannot prove.
 *
 * The pack is a plugin on a host it does not own: a scripted tool proves the
 * hook fires, not that the real CLI works; a replayed turn proves the assembly,
 * not the current model's choice. Those limits belong in the package README
 * where the next agent reads the package, not in a test comment.
 *
 * The rule mirrors DSH's `verify-package-readme-limitations`: one canonical
 * heading, at least one top-level bullet under it, no drifted variant accepted
 * as a substitute, and a justified allowlist for a package with genuinely
 * nothing to declare. The wording inside is a review question, not a predicate.
 */
export const CANONICAL_HEADING = '## Known Limitations and Deferred Work';

/**
 * Packages audited as having no deferred work, keyed by repo-relative directory.
 * An empty section here would be boilerplate, so the omission is declared with
 * its reason instead of shipped as a hollow heading.
 */
export const NO_LIMITATIONS = {};

/** A heading that reads as a limitations section — canonical or drifted. */
function isLimitationsLike(heading) {
  return /\blimitations?\b/i.test(heading)
    || /deferred work/i.test(heading)
    || /what is not here/i.test(heading)
    || /^deferred\b/i.test(heading)
    || /^non-goals?\b/i.test(heading);
}

/**
 * Drop fenced code blocks and HTML comments before scanning. A heading or a
 * bullet shown as an example (inside ``` fences) or left in a comment is not a
 * disclosure a reader sees, and accepting one would let the gate pass on a
 * document whose visible text carries no limitations section at all.
 * @param {string} text - README source
 * @returns {string} the visible prose, with fenced/comment regions blanked
 */
function visibleProse(text) {
  const lines = String(text ?? '').split('\n');
  const out = [];
  /** @type {{ char: string, length: number } | null} */
  let fence = null;
  let inComment = false;
  for (const line of lines) {
    if (fence) {
      // CommonMark: the closer is the same character, at least as long as the
      // opener, and indented no more than three spaces. A shorter run is content.
      const close = /^ {0,3}(`+|~+)\s*$/.exec(line);
      if (close && close[1][0] === fence.char && close[1].length >= fence.length) fence = null;
      out.push('');
      continue;
    }
    if (inComment) {
      if (line.includes('-->')) inComment = false;
      out.push('');
      continue;
    }
    const open = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (open) {
      fence = { char: open[1][0], length: open[1].length };
      out.push('');
      continue;
    }
    if (/^ {0,3}<!--/.test(line)) {
      if (!line.includes('-->')) inComment = true;
      out.push('');
      continue;
    }
    out.push(line);
  }
  return out.join('\n');
}

function headingsOf(text) {
  return [...text.matchAll(/^(#{1,6})\s+(.+)$/gm)].map((match) => ({
    level: match[1].length,
    raw: match[2].trim(),
    line: match[0],
    index: match.index,
  }));
}

/** The body of the section a heading opens, up to the next heading of any level. */
function sectionBody(text, heading, headings) {
  const next = headings.find((other) => other.index > heading.index);
  return text.slice(heading.index + heading.line.length, next ? next.index : text.length);
}

/**
 * Check every package README for the canonical limitations section.
 * @param {string} root - repository root
 * @param {{ allow?: Record<string, string> }} [options] - allowlist override for fixtures
 * @returns {{ ok: boolean, errors: string[], warnings: string[] }}
 */
export function checkReadmeLimitations(root, options = {}) {
  const errors = [];
  const warnings = [];
  const allow = options.allow ?? NO_LIMITATIONS;

  for (const [entry, reason] of Object.entries(allow)) {
    if (!String(reason ?? '').trim()) {
      errors.push(`allowlist entry ${entry} has no justification — state why a limitations section would be empty boilerplate`);
      continue;
    }
    if (!fs.existsSync(path.join(root, entry, 'package.json'))) {
      errors.push(`allowlist entry ${entry} does not name a scanned package — renamed or removed?`);
    }
  }

  let manifests = [];
  try {
    manifests = globFiles(path.join(root, 'packages/*/package.json')).sort();
  } catch {
    manifests = [];
  }

  for (const manifest of manifests) {
    const dir = path.dirname(manifest);
    const rel = path.relative(root, dir).split(path.sep).join('/');
    const readmeRel = `${rel}/README.md`;
    const readme = path.join(dir, 'README.md');
    if (!fs.existsSync(readme)) {
      errors.push(`${readmeRel}: package manifest has no sibling README with the "${CANONICAL_HEADING}" section`);
      continue;
    }
    const text = visibleProse(fs.readFileSync(readme, 'utf8'));
    const headings = headingsOf(text);
    const limitations = headings.filter((heading) => heading.level <= 2 && isLimitationsLike(heading.raw));
    const allowlisted = Object.hasOwn(allow, rel);

    if (allowlisted) {
      if (limitations.length > 0) {
        errors.push(`${readmeRel}: allowlisted as having no known limitations, but carries "${limitations[0].raw}"`);
      }
      continue;
    }

    const canonical = limitations.find((heading) => heading.level === 2 && heading.raw === CANONICAL_HEADING.slice(3));
    if (!canonical) {
      const drifted = limitations[0];
      errors.push(drifted
        ? `${readmeRel}: missing the canonical "${CANONICAL_HEADING}" section (found the variant "## ${drifted.raw}" instead)`
        : `${readmeRel}: missing the canonical "${CANONICAL_HEADING}" section`);
      continue;
    }
    const body = sectionBody(text, canonical, headings);
    const bullets = body.split('\n').filter((line) => /^[-*]\s+\S/.test(line));
    if (bullets.length === 0) {
      errors.push(`${readmeRel}: "${CANONICAL_HEADING}" has no bullet — the heading alone is not a disclosure`);
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}
