# Tier B — remaining uncovered lines (host)

Generated from `runtime/reports/test/lcov.info` after the single-runner migration
(Vitest in-process coverage unioned with the child-process V8 bridge). Totals:

- lines 11008/11564 = 95.19%
- branches 10202/12294 = 82.98% (floor 82, re-derived for this instrument)
- functions 1534/1599 = 95.93%

Files with remaining uncovered lines: 75.

| File | Uncovered | Lines | Uncovered line numbers |
|---|---|---|---|
| `packages/bizsim-pack/scripts/bsim/commands/doctor.ts` | 38 | 237 | 51, 52, 53, 54, 55, 67, 80, 96, 106, 107, 108, 109, 114, 146, 153, 156, 211, 214, 228, 229, 233, 234, 242, 243, 245, 246, 247, 406, 434, 435, 440, 512, 513, 560, 561, 562, 563, 565 |
| `packages/bizsim-pack/src/lib/ledger.ts` | 34 | 190 | 95, 124, 126, 163, 202, 203, 205, 206, 208, 209, 210, 212, 213, 217, 220, 226, 235, 238, 255, 262, 263, 270, 274, 324, 325, 326, 327, 328, 329, 330, 331, 332, 333, 334 |
| `packages/bizsim-pack/scripts/bsim/commands/runs.ts` | 28 | 91 | 85, 88, 105, 106, 142, 143, 144, 156, 157, 158, 159, 162, 193, 220, 221, 222, 223, 231, 232, 234, 236, 237, 239, 241, 242, 247, 248, 249 |
| `packages/bizsim-pack/scripts/bsim/commands/start.ts` | 27 | 55 | 33, 37, 38, 39, 41, 42, 44, 45, 46, 48, 51, 69, 77, 95, 100, 113, 114, 115, 118, 119, 120, 121, 122, 128, 129, 131, 132 |
| `packages/bizsim-pack/scripts/bsim/commands/uninstall.ts` | 26 | 34 | 17, 36, 58, 59, 60, 62, 63, 64, 65, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 84, 96, 97, 99 |
| `packages/bizsim-pack/src/lib/ingest-pdf.ts` | 23 | 682 | 158, 175, 199, 200, 239, 308, 312, 313, 472, 479, 491, 513, 514, 525, 592, 670, 696, 707, 720, 815, 896, 925, 1000 |
| `packages/bizsim-pack/scripts/bsim/commands/adopt.ts` | 18 | 33 | 11, 56, 57, 58, 59, 60, 61, 63, 64, 65, 66, 68, 70, 71, 74, 76, 77, 78 |
| `packages/bizsim-pack/scripts/bsim/commands/migrate.ts` | 18 | 37 | 25, 57, 77, 79, 80, 81, 83, 84, 85, 88, 89, 90, 91, 93, 94, 95, 96, 97 |
| `packages/bizsim-pack/src/lib/case-ops.ts` | 16 | 210 | 108, 263, 264, 265, 296, 364, 390, 391, 392, 394, 410, 464, 486, 512, 536, 624 |
| `packages/bizsim-pack/src/lib/ingest-ooxml.ts` | 16 | 381 | 105, 106, 107, 112, 113, 127, 128, 129, 137, 138, 179, 193, 388, 443, 529, 530 |
| `packages/bizsim-pack/src/lib/state.ts` | 16 | 222 | 219, 246, 251, 290, 293, 348, 387, 388, 389, 420, 445, 446, 467, 468, 500, 548 |
| `packages/bizsim-pack/scripts/bsim/env.ts` | 15 | 141 | 182, 187, 188, 257, 329, 330, 331, 332, 333, 334, 336, 337, 338, 339, 354 |
| `packages/bizsim-pack/scripts/bsim/commands/research.ts` | 14 | 90 | 155, 156, 157, 158, 159, 160, 161, 162, 163, 177, 178, 179, 180, 182 |
| `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts` | 12 | 134 | 74, 93, 117, 118, 142, 144, 152, 160, 161, 162, 225, 293 |
| `packages/bizsim-pack/scripts/bsim/commands/compat.ts` | 10 | 20 | 23, 25, 26, 27, 29, 30, 32, 33, 34, 45 |
| `packages/bizsim-pack/scripts/bsim/profile-patch.ts` | 10 | 81 | 41, 42, 50, 84, 87, 103, 104, 135, 167, 168 |
| `packages/bizsim-pack/src/host/trace-log.ts` | 8 | 247 | 214, 222, 223, 289, 319, 320, 373, 524 |
| `packages/bizsim-pack/src/cockpit/projection.ts` | 7 | 252 | 246, 321, 322, 527, 528, 621, 622 |
| `packages/bizsim-pack/src/lib/gates/panel.ts` | 7 | 131 | 27, 125, 192, 216, 250, 251, 257 |
| `packages/bizsim-pack/src/lib/gates/pev.ts` | 7 | 286 | 110, 177, 289, 520, 521, 534, 537 |
| `packages/bizsim-pack/src/lib/ingest-zip.ts` | 7 | 72 | 37, 43, 60, 63, 79, 80, 111 |
| `packages/bizsim-pack/src/lib/read.ts` | 7 | 75 | 108, 202, 203, 207, 215, 242, 260 |
| `packages/bizsim-pack/src/lib/trajectory-diagnose.ts` | 7 | 395 | 224, 277, 286, 288, 684, 685, 1032 |
| `packages/bizsim-pack/src/lib/workspace.ts` | 7 | 117 | 37, 44, 45, 46, 83, 220, 282 |
| `packages/bizsim-pack/src/lib/write.ts` | 7 | 148 | 54, 156, 166, 167, 168, 206, 237 |
| `packages/bizsim-pack/scripts/bsim/commands/setup.ts` | 6 | 115 | 48, 49, 96, 101, 104, 212 |
| `packages/bizsim-pack/src/cockpit/cases.ts` | 6 | 45 | 55, 56, 57, 59, 61, 85 |
| `packages/bizsim-pack/src/cockpit/routes.ts` | 6 | 338 | 133, 134, 225, 572, 821, 846 |
| `packages/bizsim-pack/src/host/workspace.ts` | 6 | 301 | 203, 250, 359, 375, 382, 547 |
| `packages/bizsim-pack/src/lib/brief-core.ts` | 6 | 210 | 91, 113, 212, 245, 307, 376 |
| `packages/bizsim-pack/src/lib/gates/basis.ts` | 6 | 144 | 82, 83, 168, 169, 182, 242 |
| `packages/bizsim-pack/src/lib/trace.ts` | 6 | 196 | 146, 422, 551, 561, 572, 625 |
| `packages/bizsim-pack/scripts/bsim/commands/clean.ts` | 5 | 27 | 55, 57, 59, 60, 62 |
| `packages/bizsim-pack/scripts/bsim/commands/ledger.ts` | 5 | 82 | 144, 145, 160, 161, 188 |
| `packages/bizsim-pack/src/cockpit/process.ts` | 5 | 225 | 336, 337, 339, 432, 521 |
| `packages/bizsim-pack/src/host/default-workspace.ts` | 5 | 170 | 125, 207, 208, 209, 509 |
| `packages/bizsim-pack/src/lib/decisions.ts` | 5 | 80 | 70, 224, 225, 227, 228 |
| `packages/bizsim-pack/scripts/bsim/commands/archive.ts` | 4 | 22 | 18, 37, 58, 59 |
| `packages/bizsim-pack/scripts/bsim/commands/export.ts` | 4 | 19 | 51, 52, 54, 56 |
| `packages/bizsim-pack/scripts/bsim/commands/ingest.ts` | 4 | 19 | 34, 40, 41, 44 |
| `packages/bizsim-pack/src/host/session-link.ts` | 4 | 74 | 55, 56, 155, 156 |
| `packages/bizsim-pack/src/lib/brief-render.ts` | 4 | 146 | 151, 269, 319, 359 |
| `packages/bizsim-pack/src/lib/case-create.ts` | 4 | 74 | 43, 50, 81, 82 |
| `packages/bizsim-pack/src/lib/gates/assessment.ts` | 4 | 124 | 20, 45, 46, 175 |
| `packages/bizsim-pack/src/lib/gates/brief.ts` | 4 | 69 | 54, 101, 142, 143 |
| `packages/bizsim-pack/src/lib/gates/final.ts` | 4 | 175 | 64, 234, 235, 315 |
| `packages/bizsim-pack/src/lib/gates/scenario.ts` | 4 | 204 | 215, 216, 226, 227 |
| `packages/bizsim-pack/src/lib/gates/structure.ts` | 4 | 123 | 96, 133, 161, 162 |
| `packages/bizsim-pack/src/lib/ingest.ts` | 4 | 312 | 257, 296, 297, 351 |
| `packages/bizsim-pack/src/lib/paths.ts` | 4 | 175 | 155, 204, 336, 356 |
| `packages/bizsim-pack/src/lib/session-log.ts` | 4 | 438 | 136, 145, 618, 619 |
| `packages/bizsim-pack/src/lib/setup-record.ts` | 4 | 80 | 92, 96, 111, 200 |
| `packages/bizsim-pack/scripts/bsim/cli.mjs` | 3 | 13 | 23, 31, 32 |
| `packages/bizsim-pack/src/lib/digest.ts` | 3 | 54 | 52, 66, 67 |
| `packages/bizsim-pack/src/lib/gates/sources.ts` | 3 | 164 | 69, 70, 136 |
| `packages/bizsim-pack/src/lib/gates/trace.ts` | 3 | 84 | 85, 123, 136 |
| `packages/bizsim-pack/src/lib/pack-id.ts` | 3 | 101 | 86, 102, 207 |
| `packages/bizsim-pack/src/lib/pack.ts` | 3 | 134 | 295, 336, 413 |
| `packages/bizsim-pack/src/lib/present-receipt.ts` | 3 | 67 | 48, 186, 192 |
| `packages/bizsim-pack/scripts/bsim/args.ts` | 2 | 64 | 128, 178 |
| `packages/bizsim-pack/scripts/bsim/commands/calc.ts` | 2 | 39 | 36, 37 |
| `packages/bizsim-pack/scripts/bsim/commands/pack.ts` | 2 | 15 | 18, 19 |
| `packages/bizsim-pack/src/lib/case-archive.ts` | 2 | 77 | 82, 83 |
| `packages/bizsim-pack/src/lib/gates/frame.ts` | 2 | 56 | 95, 117 |
| `packages/bizsim-pack/src/lib/manual.ts` | 2 | 32 | 29, 30 |
| `packages/bizsim-pack/src/lib/navigation.ts` | 2 | 78 | 167, 188 |
| `packages/bizsim-pack/scripts/bsim/commands/rerun.ts` | 1 | 31 | 32 |
| `packages/bizsim-pack/src/lib/document.ts` | 1 | 353 | 764 |
| `packages/bizsim-pack/src/lib/gates/agent-pack.ts` | 1 | 23 | 54 |
| `packages/bizsim-pack/src/lib/gates/plan.ts` | 1 | 68 | 122 |
| `packages/bizsim-pack/src/lib/init.ts` | 1 | 91 | 189 |
| `packages/bizsim-pack/src/lib/posture.ts` | 1 | 53 | 52 |
| `packages/bizsim-pack/src/lib/publish.ts` | 1 | 88 | 128 |
| `packages/bizsim-pack/src/lib/research.ts` | 1 | 94 | 248 |
| `packages/bizsim-pack/src/lib/run-question.ts` | 1 | 17 | 38 |
