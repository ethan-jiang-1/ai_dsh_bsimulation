# 专家评审简报（冻结）

- Run: specimen-seasonal-goods-inventory
- Decision question: 冬季旺季备货加上 30% 预付、MOQ 与 2 期交期，少卖三成会压死多少流动资金？
- Basis summary (B-* refs): B-01(600000 CNY), B-02(180 CNY/unit), B-03(2750 units, conditional), B-04(0.3 ratio), B-05(missing), B-06(missing)
- Scenario table (S-* refs): base, split_replenish
- Red-team summary: 暖冬少卖让一次性 3600 件重仓留下高额压款与滞销库存
- Questions for every panelist: 应一次订足 3600 件还是改为首单 2000 件加滚动追单？
- Lens: cfo / ops / cmo
- Allowed files: basis/BASIS.md, scenarios/SCENARIOS.md
- Output path: `panel/verdicts/<lens>.json`
