import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateComposerGeometry, evaluateDocActionsGeometry, evaluateOcclusionChecks } from '../../../probes/e2e/dom-replay.mjs';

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

test('evaluateDocActionsGeometry passes narrow 390px compact menu + desktop inline header and catches vertical wrap/truncation/offscreen clipping', () => {
  const passCompact = evaluateDocActionsGeometry({
    viewportWidth: 390,
    minButtons: 1,
    header: { clientWidth: 195, scrollWidth: 195, top: 8, bottom: 46, right: 207 },
    buttons: [
      { label: 'Actions ▾', left: 112, right: 174, top: 14, bottom: 40, width: 62, height: 26, scrollWidth: 62, clientWidth: 62 },
    ],
    menu: { left: 55, right: 207, top: 46, bottom: 110, items: 2 },
  });
  assert.equal(passCompact.ok, true);

  const passDesktop = evaluateDocActionsGeometry({
    viewportWidth: 1280,
    minButtons: 2,
    header: { clientWidth: 400, scrollWidth: 400, top: 8, bottom: 46, right: 1260 },
    buttons: [
      { label: 'Brief', left: 1080, right: 1127, top: 14, bottom: 40, width: 47, height: 26, scrollWidth: 47, clientWidth: 47 },
      { label: 'Copy', left: 1130, right: 1185, top: 14, bottom: 40, width: 55, height: 26, scrollWidth: 55, clientWidth: 55 },
    ],
  });
  assert.equal(passDesktop.ok, true);

  const failWrapTruncate = evaluateDocActionsGeometry({
    viewportWidth: 1280,
    minButtons: 2,
    header: { clientWidth: 400, scrollWidth: 400, top: 8, bottom: 46, right: 1260 },
    buttons: [
      { label: 'Brief', left: 1180, right: 1201, top: -1, bottom: 27, width: 21, height: 28, scrollWidth: 43, clientWidth: 17 },
      { label: 'Copy', left: 1180, right: 1201, top: 27, bottom: 55, width: 21, height: 28, scrollWidth: 32, clientWidth: 17 },
    ],
  });
  assert.equal(failWrapTruncate.ok, false);
  assert.ok(failWrapTruncate.problems.some((p) => /overflows header top/i.test(p)), JSON.stringify(failWrapTruncate.problems));
  assert.ok(failWrapTruncate.problems.some((p) => /overflows header bottom/i.test(p)), JSON.stringify(failWrapTruncate.problems));
  assert.ok(failWrapTruncate.problems.some((p) => /label truncated/i.test(p)), JSON.stringify(failWrapTruncate.problems));

  const failClip = evaluateDocActionsGeometry({
    viewportWidth: 390,
    minButtons: 2,
    header: { clientWidth: 195, scrollWidth: 284, top: 8, bottom: 46, right: 207 },
    buttons: [
      { label: 'Brief', left: 160, right: 205, top: 14, bottom: 40, width: 45, height: 26, scrollWidth: 45, clientWidth: 45 },
      { label: 'One-pager', left: 208, right: 280, top: 14, bottom: 40, width: 72, height: 26, scrollWidth: 72, clientWidth: 72 },
    ],
  });
  assert.equal(failClip.ok, false);
  assert.ok(failClip.problems.some((p) => /overflows horizontally/i.test(p)), JSON.stringify(failClip.problems));
  assert.ok(failClip.problems.some((p) => /clips right edge/i.test(p)), JSON.stringify(failClip.problems));
});

test('evaluateOcclusionChecks passes clear hit-targets and catches elementFromPoint overlay occlusion', () => {
  const clear = evaluateOcclusionChecks([
    { label: 'Brief', tag: 'button', cx: 120, cy: 40, sameOrContained: true, hitTag: 'button.bsim-btn' },
  ]);
  assert.equal(clear.ok, true);
  assert.deepEqual(clear.problems, []);

  const blocked = evaluateOcclusionChecks([
    { label: 'Submit', tag: 'button', cx: 180, cy: 90, sameOrContained: false, hitTag: 'div.sticky-overlay' },
  ]);
  assert.equal(blocked.ok, false);
  assert.ok(blocked.problems.some((p) => /occluded at \(180,90\) by div\.sticky-overlay/.test(p)));
});
