# 专家评审简报（冻结）

- Run: specimen-bp-hardtech-mfg
- Decision question: 800 万资本金，应在良率未稳时重投 550 万自建产线，还是先轻资产外包试产保住现金？
- Basis summary (B-* refs): B-01(8000000 CNY), B-02(5500000 CNY/month), B-03(6200 unit/month, conditional), B-04(0 unit/month), B-05(0.86 ratio, conditional), B-06(340 CNY/unit), B-07(215 CNY/unit), B-08(185 CNY/unit), B-09(165 CNY/unit), B-10(260000 CNY/month), B-11(missing), B-12(missing)
- Scenario table (S-* refs): base, outsource_first
- Red-team summary: 前期 3 个月零产出 + 2 个月回款滞后 + 550 万重投三重叠加，良率做到 100% 仍会断流。
- Questions for every panelist: 在 800 万资本金与 2 个月回款账期下，是否放弃立即自建产线、改走先外包试产？
- Lens: cfo / ops / cmo
- Allowed files: basis/BASIS.md, scenarios/SCENARIOS.md
- Output path: `panel/verdicts/<lens>.json`
