# Session A — 2026-12-15, ~22:59–23:07 (Playwright then Selenium, back to back)

Output of `node scripts/compare.mts report` as printed by the run. The Playwright raw file of this session was overwritten by session B; the table below is its only record.

| Scenario                                 | Selenium median | Selenium p90 | Playwright median | Playwright p90 | Failed runs (Se / PW) |
| ---------------------------------------- | --------------: | -----------: | ----------------: | -------------: | :-------------------: |
| LoginTests.standardUserCanLogin          |          955 ms |      1122 ms |            581 ms |         700 ms |      0/20 · 0/20      |
| LoginTests.lockedOutUserSeesError        |          917 ms |      1131 ms |            522 ms |         680 ms |      0/20 · 0/20      |
| LoginTests.invalidCredentialsShowError   |          929 ms |      1055 ms |            510 ms |         584 ms |      0/20 · 0/20      |
| CartTests.addSingleItemToCart            |         1053 ms |      1232 ms |            817 ms |         923 ms |      0/20 · 0/20      |
| CartTests.addMultipleItemsAndVerifyCart  |         3455 ms |      4016 ms |            786 ms |         856 ms |      0/20 · 0/20      |
| CartTests.removeItemFromCart             |         1306 ms |      1424 ms |            853 ms |         912 ms |      0/20 · 0/20      |
| CheckoutTests.completeSingleItemCheckout |         1792 ms |      2208 ms |           1044 ms |        1119 ms |      0/20 · 0/20      |
| CheckoutTests.completeMultiItemCheckout  |         1873 ms |      2051 ms |           1091 ms |        1173 ms |      0/20 · 0/20      |
| **Sum of medians**                       |    **12280 ms** |              |       **6204 ms** |                |       **0 · 0**       |

Selenium: 20 runs on 2026-12-15; median Maven invocation 25535 ms (incl. compile + JVM start).
Playwright: 20 runs on 2026-12-15; one invocation with --repeat-each, 163086 ms in total.
