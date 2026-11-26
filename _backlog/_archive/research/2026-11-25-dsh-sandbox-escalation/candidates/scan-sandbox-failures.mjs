#!/usr/bin/env node
/**
 * 草稿：扫出真的撞上 `SANDBOX_UNAVAILABLE` 的会话日志，给“坏沙箱”定个规模。
 *
 *   node _backlog/_archive/research/2026-11-25-dsh-sandbox-escalation/candidates/scan-sandbox-failures.mjs
 *   ... --since 2026-11-20 --root ~/.dsh/sessions --root <repo>/runtime/harness-home/sessions
 *
 * 只读：解 zstd 帧、统计字符串，不写任何文件。默认扫两个 home：
 * `~/.dsh`（全局）与仓内 `runtime/harness-home`（dev）。`--since` 是本地日期。
 *
 * 这是 candidates 草稿，不是材料；稳定后应变成一个 checks 套件（若值得）。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readSessionText } from '../../../../../packages/bizsim-pack/src/lib/session-log.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../../../../..');

const argv = process.argv.slice(2);
const flag = (name, fallback) => {
  const index = argv.indexOf(name);
  return index >= 0 ? argv[index + 1] ?? fallback : fallback;
};
const since = Date.parse(`${flag('--since', new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10))}T00:00:00`);
const roots = argv.filter((arg, i) => arg === '--root' && argv[i + 1]).map((_, i) => null);
const explicitRoots = [];
for (let i = 0; i < argv.length; i += 1) if (argv[i] === '--root' && argv[i + 1]) explicitRoots.push(argv[i + 1]);
const searchRoots = explicitRoots.length > 0
  ? explicitRoots.map((entry) => entry.replace(/^~/, os.homedir()))
  : [path.join(os.homedir(), '.dsh/sessions'), path.join(REPO, 'runtime/harness-home/sessions')];

let files = 0;
let failed = 0;
const hits = [];
const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) { walk(file); continue; }
    if (!entry.name.endsWith('.zstd')) continue;
    if (fs.statSync(file).mtimeMs < since) continue;
    files += 1;
    let text = '';
    try { text = readSessionText(file); } catch { failed += 1; continue; }
    const count = (text.match(/no sandbox backend is usable/g) ?? []).length;
    if (count > 0) hits.push({ file: path.relative(os.homedir(), file), count });
  }
};
for (const root of searchRoots) {
  if (!fs.existsSync(root)) continue;
  walk(root);
}
process.stdout.write(`scanned ${files} session log(s), unreadable ${failed}, hitting SANDBOX_UNAVAILABLE ${hits.length}\n`);
for (const hit of hits) process.stdout.write(`  ${hit.count}x  ${hit.file}\n`);
process.exitCode = hits.length > 0 ? 1 : 0;
