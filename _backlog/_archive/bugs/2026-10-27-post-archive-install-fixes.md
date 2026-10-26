# BUG-014: post-coexistence upgrade defaults and reasoning-as-answer

> 严重级别: P1 | 发现: 2026-10-27 | 状态: 已修 
> 修复: none

## 症状

Two issues surfaced after the coexistence change was archived:

1. A real 0.1.2 dedicated profile upgraded directly to 0.1.3 lost the bundle
   defaults: the effective default preset became `standard` and the locale row
   lost `preference: zh`. The new (polite) bundle intentionally no longer sets
   them, but no migration made the change visible or recoverable without a
   manual `--profile-mode dedicated`.
2. An npm DSH page turn with a reasoning model produced a session log
   `assistant/message` containing `reasoning` + `text`. `summarizeSessionLog`
   returned the reasoning prelude as `lastAssistant` / the probe's `answer`,
   even though the page showed the final visible answer.

## 根因

- `setup` auto-detection treated an old setup-owned profile as shared because
  its workspace-controller row made the patch look like user content.
- `doctor` did not warn that a dedicated profile had lost its setup defaults.
- `contentText` joined all content blocks and preferred an object's `text`
  before considering block type, so a reasoning block could win the 240-char
  `lastAssistant` slice.

## 复现

```sh
# 1. real 0.1.2 tarball from c7cde8e, dedicated setup, then add 0.1.3
DSH_HOME=/tmp/h dsh --profile bizsim --dump-config | grep -A3 'id: locale'
# after upgrade: preference missing; default standard

# 2. page/model turn with a reasoning+text assistant message
# lastAssistant was the reasoning prelude, not the visible answer token
```

## 修好判据

- a legacy setup-owned profile (setup.json exists, only base/web/pack, workspace
  row matches) auto-detects as dedicated on rerun;
- doctor reports `WARN profile-defaults` until lead/zh are restored;
- a reasoning+text message summarizes the visible `text` channel, with a
  regression test;
- the final 0.1.5 npm page turn reports the visible answer in both the page and
  the session-log summary.

## 修复关联

- none (0-change direct edit, 2026-10-27):
  `scripts/bsim/commands/setup.mjs` legacy dedicated detection;
  `scripts/bsim/commands/doctor.mjs` `profile-defaults` warning;
  `src/lib/session-log.mjs` prefers visible text blocks;
  `tests/installation/setup-doctor-boundaries.test.mjs` and
  `tests/lib/session-log.test.mjs` regressions.
