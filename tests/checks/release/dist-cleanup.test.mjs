import test from 'node:test';
import assert from 'node:assert/strict';
import { staleDistTarballs } from '../../../tools/release/dist-cleanup.mjs';

test('a cut removes only this pack\'s tarballs and never the tracked manual', () => {
  const names = [
    '安装手册.md',
    'dsh-bizsim-pack-0.5.3.tgz',
    'dsh-bizsim-pack-0.5.4.tgz',
    'other-pack-9.9.9.tgz',
    'notes.txt',
    '.DS_Store',
  ];
  assert.deepEqual(staleDistTarballs(names, { packName: 'dsh-bizsim-pack' }), [
    'dsh-bizsim-pack-0.5.3.tgz',
    'dsh-bizsim-pack-0.5.4.tgz',
  ]);
});

test('an empty _dist and another pack are no-ops', () => {
  assert.deepEqual(staleDistTarballs([], { packName: 'dsh-bizsim-pack' }), []);
  assert.deepEqual(staleDistTarballs(['other-1.0.0.tgz'], { packName: 'dsh-bizsim-pack' }), []);
});
