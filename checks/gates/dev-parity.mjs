import fs from 'node:fs';
import path from 'node:path';
import { exists } from './lib.mjs';

/** The mechanism points the parity table must keep, one row each. */
export const PARITY_POINTS = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'];

/** The install line every product-facing doc must lead with. */
const HOST_INSTALL = 'dsh plugin';

export function checkDevParity(root) {
  const errors = [];
  const readme = path.join(root, 'tools/dev/README.md');
  if (!exists(readme)) {
    return { ok: false, errors: ['missing tools/dev/README.md (the parity table lives there)'] };
  }
  const text = fs.readFileSync(readme, 'utf8');
  const start = text.indexOf('## Dev/product parity');
  if (start < 0) {
    return { ok: false, errors: ['tools/dev/README.md has no "## Dev/product parity" section'] };
  }
  const rest = text.slice(start);
  const end = rest.indexOf('\n## ', 4);
  const section = (end < 0 ? rest : rest.slice(0, end)).trim();
  if (!section.includes('| # | Mechanism |')) {
    errors.push('parity table is missing its header row');
  }
  for (const point of PARITY_POINTS) {
    if (!new RegExp(`^\\| ${point} \\|`, 'm').test(section)) {
      errors.push(`parity table is missing row ${point}`);
    }
  }
  // Every row must name where its claim can be checked: a file, gate, or test.
  for (const line of section.split('\n').filter((item) => /^\| P\d+ \|/.test(item))) {
    const evidence = line.replace(/\|$/, '').split('|').pop()?.trim() ?? '';
    if (!/`[^`]+`/.test(evidence)) {
      errors.push(`parity row has no evidence naming a file, gate, or test: ${line.slice(0, 60)}…`);
    }
  }
  // The product path leads with the host's command; a doc that leads with a
  // local link is describing dev to someone who is not a developer.
  const authoring = path.join(root, 'docs/engineering/plugin-authoring.md');
  if (exists(authoring)) {
    const guide = fs.readFileSync(authoring, 'utf8');
    const install = guide.indexOf('## Install shapes');
    if (install < 0) {
      errors.push('docs/engineering/plugin-authoring.md lost its "## Install shapes" section');
    } else {
      const block = guide.slice(install);
      if (!block.includes(HOST_INSTALL)) {
        errors.push('guide 62 install section does not name the host install command');
      }
      // The first install spec a reader meets must be the product one, not a link.
      const firstAdd = /add (\S+)/.exec(block)?.[1] ?? '';
      if (firstAdd.startsWith('link:')) {
        errors.push('guide 62 leads its install section with a link: install; the product spec comes first');
      }
      if (!/not evidence for a release|never with\s+`?link:/i.test(block)) {
        errors.push('guide 62 install section must say a linked install is not release evidence');
      }
    }
  }
  const vendorInstallCarriers = [
    'AGENTS.md',
    'tools/dev/README.md',
    'tools/dev/vendor-build.sh',
    'docs/engineering/dev-environment.md',
    'docs/engineering/evaluation.md',
    'checks/test/run.mjs',
    'checks/test/run-whole-client.mjs',
    '.github/workflows/release-canary.yml',
  ];
  for (const rel of vendorInstallCarriers) {
    const file = path.join(root, rel);
    if (!exists(file)) continue;
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    for (let idx = 0; idx < lines.length; idx += 1) {
      const line = lines[idx];
      if (!/pnpm\s+--dir\s+vendor\/dsh\s+install\b/.test(line)) continue;
      if (!line.includes('--frozen-lockfile') || !line.includes('--pm-on-fail=ignore')) {
        errors.push(`${rel}:${idx + 1}: vendor/dsh install command must include --frozen-lockfile and --pm-on-fail=ignore`);
      }
    }
  }
  return { ok: errors.length === 0, errors };
}
