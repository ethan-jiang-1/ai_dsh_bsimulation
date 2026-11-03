/**
 * The two filesystem reads every gate needs.
 *
 * These lived inside `md.mjs`, which made a markdown helper the module you
 * imported to check whether a file exists. Sixteen modules imported `md.mjs`;
 * three of them wanted nothing but these.
 */
import fs from 'node:fs';

export function exists(p) {
  return fs.existsSync(p);
}

export function read(p) {
  return fs.readFileSync(p, 'utf8');
}
