import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../helpers/run.mjs';

const MANUAL = fs.readFileSync(path.join(ROOT, '_dist/安装手册.md'), 'utf8');

const SECTIONS = [
  '一、这是什么',
  '二、前置条件',
  '三、选择运行时',
  '四、安装',
  '五、首次启动',
  '六、验证',
  '七、配置',
  '八、升级',
  '九、卸载与数据',
  '十、故障排查',
];

test('the generated manual carries the ten install sections', () => {
  for (const section of SECTIONS) {
    assert.ok(MANUAL.includes(`## ${section}`), `manual is missing ## ${section}`);
  }
  assert.match(MANUAL, /## 十一、安全/, 'manual is missing the security section');
  assert.match(MANUAL, /## 十二、已知限制与证据/);
});

test('the manual never teaches an installed bin or a dead index step', () => {
  assert.doesNotMatch(MANUAL, /\.bin\/bsim/, 'the manual still teaches node_modules/.bin/bsim');
  assert.match(MANUAL, /node\/?.*scripts\/bsim\/cli\.mjs|node ".*scripts\/bsim\/cli\.mjs"/);
  if (!fs.existsSync(path.join(ROOT, 'market-index.json'))) {
    assert.match(MANUAL, /还没有可托管的/, 'the manual must defer the Discover step when no index exists');
    assert.doesNotMatch(MANUAL, /填本仓库根 `market-index\.json`/, 'the manual points at a missing index file');
  }
});

test('the manual states restart, no rollback, and what uninstall keeps', () => {
  assert.match(MANUAL, /重启 profile/);
  assert.match(MANUAL, /没有命令级回滚/);
  assert.match(MANUAL, /卸载不会删除 run/);
  assert.match(MANUAL, /--legacy-rows/);
});

test('the manual uninstalls before removing the package', () => {
  const start = MANUAL.indexOf('## 九、卸载与数据');
  const end = MANUAL.indexOf('## 十、故障排查', start);
  assert.ok(start >= 0 && end > start, 'manual is missing ## 九、卸载与数据');
  const section = MANUAL.slice(start, end);
  const uninstall = section.indexOf('uninstall --profile');
  const remove = section.indexOf('remove dsh-bizsim-pack');
  assert.ok(uninstall >= 0 && remove >= 0, 'manual uninstall section is missing the uninstall pair');
  assert.ok(uninstall < remove, 'the manual removes the package before it can run the data CLI');
});
