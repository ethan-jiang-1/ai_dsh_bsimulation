#!/usr/bin/env node
/**
 * Static release-tag manifest check. A version tag must carry the packaged
 * surface, not only the version string: `pnpm pack` from the tag must produce a
 * pack with the bsim bin, bundle/client exports, license/icon/locale and the
 * DSH/Node engine ranges.
 *
 * Usage: node checks/release/tag-manifest.mjs <tag> [--at-head]
 * Run with `--at-head` before pushing a release; without it, a released tag may
 * be an ancestor of HEAD because later commits are normal. `pnpm verify`
 * applies the manifest checks to the tag that matches the current version.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REQUIRED_FILES = ['LICENSE', 'icon.svg', 'locale/*.json'];

export function tagManifestProblems(manifest, tag) {
  const problems = [];
  const expected = String(tag).replace(/^v/, '');
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    return ['manifest is not an object'];
  }
  if (String(manifest.version ?? '') !== expected) {
    problems.push(`version ${manifest.version ?? '(missing)'} != tag ${expected}`);
  }
  if (manifest.bin !== undefined) {
    problems.push('bin is not allowed (the data CLI is a pack script, not a package bin)');
  }
  const patches = manifest.dsh?.bundle?.patch;
  if (!Array.isArray(patches) || patches.length === 0) {
    problems.push('missing dsh.bundle.patch');
  }
  const client = manifest.dsh?.client;
  if (!client || client.platform !== 'web' || !Array.isArray(client.inject) || client.inject.length === 0) {
    problems.push('missing dsh.client (platform web + inject list)');
  }
  for (const exportName of ['./client', './locale/*.json', './icon']) {
    if (typeof manifest.exports?.[exportName] !== 'string') {
      problems.push(`missing exports["${exportName}"]`);
    }
  }
  const files = Array.isArray(manifest.files) ? manifest.files : [];
  for (const required of REQUIRED_FILES) {
    if (!files.includes(required)) problems.push(`files does not include ${required}`);
  }
  if (typeof manifest.engines?.dsh !== 'string' || manifest.engines.dsh.trim() === '') {
    problems.push('missing engines.dsh');
  } else if (!/<\s*\d/.test(manifest.engines.dsh)) {
    problems.push('engines.dsh must declare a tested upper bound');
  }
  if (typeof manifest.engines?.node !== 'string' || manifest.engines.node.trim() === '') {
    problems.push('missing engines.node');
  }
  return problems;
}

/**
 * A current-version tag is a release claim. Before push, `--at-head` requires the
 * tag to be HEAD, which catches tagging a commit other than the release one.
 * After release, HEAD moves on with normal commits; the default mode accepts a
 * tag that is an ancestor of HEAD and rejects a tag from an unrelated branch.
 * Historical tags are exempt, so a superseded pre-publication tag does not make
 * every later tree red.
 * @param {{tag: string, currentVersion: string, head: string, tagCommit: string | null, atHead?: boolean, ancestor?: boolean}} input
 * @returns {string[]} release-blocking problems
 */
export function tagHeadProblems({ tag, currentVersion, head, tagCommit, atHead = false, ancestor = true }) {
  if (tag !== currentVersion) return [];
  if (!tagCommit) return [`tag ${tag} does not resolve to a commit`];
  if (tagCommit === head) return [];
  if (atHead) {
    return [`tag ${tag} points at ${tagCommit}, but HEAD is ${head}; release tags must point at the release commit`];
  }
  if (!ancestor) {
    return [`tag ${tag} points at ${tagCommit}, which is not an ancestor of HEAD ${head}`];
  }
  return [];
}

export function readTagManifest(tag) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const raw = execFileSync('git', ['show', `${tag}:packages/bizsim-pack/package.json`], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return JSON.parse(raw);
}

function main() {
  const args = process.argv.slice(2);
  const atHead = args.includes('--at-head');
  const tag = args.find((arg) => !arg.startsWith('--'));
  if (!tag) {
    console.error('usage: node checks/release/tag-manifest.mjs <tag> [--at-head]');
    process.exit(2);
  }
  let manifest;
  try {
    manifest = readTagManifest(tag);
  } catch (error) {
    console.error(`tag ${tag}: cannot read packages/bizsim-pack/package.json: ${String(error.stderr ?? error.message).trim()}`);
    process.exit(1);
  }
  const problems = tagManifestProblems(manifest, tag);
  let behind = false;
  try {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
    const currentVersion = JSON.parse(fs.readFileSync(path.join(root, 'packages/bizsim-pack/package.json'), 'utf8')).version;
    const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
    const tagCommit = execFileSync('git', ['rev-list', '-n1', tag], { cwd: root, encoding: 'utf8' }).trim();
    let ancestor = true;
    if (tagCommit !== head) {
      behind = true;
      try {
        execFileSync('git', ['merge-base', '--is-ancestor', tagCommit, head], { cwd: root, stdio: 'ignore' });
      } catch (error) {
        if (error.status === 1) ancestor = false;
        else throw error;
      }
    }
    problems.push(...tagHeadProblems({ tag, currentVersion, head, tagCommit, atHead, ancestor }));
  } catch (error) {
    problems.push(`cannot check tag HEAD: ${String(error.stderr ?? error.message).trim()}`);
  }
  if (problems.length > 0) {
    console.error(`tag ${tag}: FAIL`);
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
  console.log(`tag ${tag}: PASS${behind && !atHead ? ' (ancestor of HEAD; HEAD is ahead)' : ''}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
