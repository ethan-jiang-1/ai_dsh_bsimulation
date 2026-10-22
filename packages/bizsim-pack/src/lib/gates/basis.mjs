import path from 'node:path';
import { exists, has, read } from '../md.mjs';

export function checkBasis(runDir) {
  const errors = [];
  const basis = path.join(runDir, 'basis/BASIS.md');
  if (!exists(basis)) return { ok: false, errors: ['missing basis/BASIS.md'] };
  const text = read(basis);
  if (!has(text, '## Basis Items')) errors.push('missing ## Basis Items');
  if (!has(text, 'basis_id')) errors.push('missing basis_id column');
  if (!/\|\s*B-\d+/.test(text)) errors.push('no B-* row');
  if (!has(text, '## Readiness Summary')) errors.push('missing ## Readiness Summary');
  const json = path.join(runDir, 'basis/basis.json');
  if (!exists(json)) {
    errors.push('missing basis/basis.json');
  } else {
    try {
      const data = JSON.parse(read(json));
      if (!Array.isArray(data.items)) errors.push('basis.json items must be an array');
    } catch (error) {
      errors.push(`basis.json: ${error.message}`);
    }
  }
  return { ok: errors.length === 0, errors };
}
