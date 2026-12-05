import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateComposerGeometry, evaluateDocActionsGeometry } from '../../../probes/e2e/dom-replay.mjs';

test('evaluateComposerGeometry passes clean non-overlapping 390px toolbar and contained pace menu', () => {
  const res = evaluateComposerGeometry({
    viewportWidth: 390,
    card: { clientWidth: 344, scrollWidth: 344 },
    buttons: [
      { label: '+', left: 20, right: 48, top: 100, bottom: 128, width: 28, height: 28 },
      { label: '完全权限', left: 54, right: 126, top: 100, bottom: 128, width: 72, height: 28 },
      { label: '资料文件夹', left: 132, right: 224, top: 100, bottom: 128, width: 92, height: 28 },
      { label: '设置 · 自动', left: 20, right: 112, top: 134, bottom: 162, width: 92, height: 28 },
    ],
    menu: { left: 210, right: 360, top: 40, bottom: 130 },
  });
  assert.equal(res.ok, true);
  assert.deepEqual(res.problems, []);
});

test('evaluateComposerGeometry catches BUG-433 horizontal card overflow and pairwise button overlap', () => {
  const res = evaluateComposerGeometry({
    viewportWidth: 390,
    card: { clientWidth: 295, scrollWidth: 333 },
    buttons: [
      { label: '完全权限', left: 116, right: 160, top: 100, bottom: 128, width: 44, height: 28 },
      { label: '资料文件夹', left: 147, right: 245, top: 100, bottom: 128, width: 98, height: 28 },
    ],
    menu: { left: 180, right: 340, top: 40, bottom: 100 },
  });
  assert.equal(res.ok, false);
  assert.ok(res.problems.some((p) => /overflows horizontally/i.test(p)), `expected overflow problem, got ${JSON.stringify(res.problems)}`);
  assert.ok(res.problems.some((p) => /button overlap/i.test(p)), `expected overlap problem, got ${JSON.stringify(res.problems)}`);
});

test('evaluateComposerGeometry catches BUG-434 pace menu clipping outside 390px viewport', () => {
  const res = evaluateComposerGeometry({
    viewportWidth: 390,
    card: { clientWidth: 344, scrollWidth: 344 },
    buttons: [
      { label: '设置', left: 20, right: 100, top: 100, bottom: 128, width: 80, height: 28 },
    ],
    menu: { left: 280, right: 430, top: 40, bottom: 100 },
  });
  assert.equal(res.ok, false);
  assert.ok(res.problems.some((p) => /clips right viewport/i.test(p)), `expected right-clip problem, got ${JSON.stringify(res.problems)}`);
});

test('evaluateComposerGeometry rejects collapsed card and missing pace menu', () => {
  const collapsed = evaluateComposerGeometry({
    viewportWidth: 390,
    card: { clientWidth: 0, scrollWidth: 0 },
    buttons: [
      { label: '+', left: 0, right: 20, top: 0, bottom: 20, width: 20, height: 20 },
      { label: 'a', left: 30, right: 60, top: 0, bottom: 20, width: 30, height: 20 },
      { label: 'b', left: 70, right: 110, top: 0, bottom: 20, width: 40, height: 20 },
    ],
    menu: null,
  });
  assert.equal(collapsed.ok, false);
  assert.ok(collapsed.problems.some((p) => /collapsed/i.test(p)), JSON.stringify(collapsed.problems));
  assert.ok(collapsed.problems.some((p) => /pace menu did not mount/i.test(p)), JSON.stringify(collapsed.problems));
});

test('evaluateDocActionsGeometry passes wrapped 390px split doc-actions and catches offscreen clipping', () => {
  const pass = evaluateDocActionsGeometry({
    viewportWidth: 390,
    header: { clientWidth: 195, scrollWidth: 195, right: 207 },
    buttons: [
      { label: 'Brief', left: 95, right: 142, top: 10, bottom: 32, width: 47, height: 22 },
      { label: 'One-pager', left: 95, right: 170, top: 34, bottom: 56, width: 75, height: 22 },
    ],
  });
  assert.equal(pass.ok, true);

  const fail = evaluateDocActionsGeometry({
    viewportWidth: 390,
    header: { clientWidth: 195, scrollWidth: 284, right: 207 },
    buttons: [
      { label: 'Brief', left: 160, right: 205, top: 10, bottom: 32, width: 45, height: 22 },
      { label: 'One-pager', left: 208, right: 280, top: 10, bottom: 32, width: 72, height: 22 },
    ],
  });
  assert.equal(fail.ok, false);
  assert.ok(fail.problems.some((p) => /overflows horizontally/i.test(p)), JSON.stringify(fail.problems));
  assert.ok(fail.problems.some((p) => /clips right edge/i.test(p)), JSON.stringify(fail.problems));
});
