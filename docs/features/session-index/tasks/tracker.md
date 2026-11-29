# Tracker — session-index

Статуси: `todo` · `in_progress` · `blocked` · `review` · `done`. `implement` оновлює Status і Step після кожної задачі.
Step: `SELECT` · `RED` · `GREEN` · `REFACTOR` · `GATE` · `REVIEW` · `COMMIT`; до початку — `—`, для blocked — причина.

| # | Task | Layer | Owner | Estimate | Blocked by | Status | Step |
|---|---|---|---|---|---|---|---|
| T1 | [Зібрати метадані основних файлів сесій](./scan-session-metadata.md) | infra | maintainer | 4h | — | done | COMMIT |
| T2 | [Відобразити відмови та зміни джерела у звіті сканування](./isolate-scan-failures.md) | infra | maintainer | 4h | T1 | done | COMMIT |
| T3 | [Підготувати похідні шляхи, порядок і ліміт індексу](./prepare-session-index.md) | domain | maintainer | 4h | — | done | COMMIT |
| T4 | [Показати метадані сесій і повні значення полів](./render-session-rows.md) | ui | maintainer | 4h | T1, T3 | done | COMMIT |
| T5 | [Додати GET-форму кількості й пояснення станів джерела](./render-controls-and-source-states.md) | ui | maintainer | 4h | T2, T4 | done | COMMIT |
| T6 | [Підключити індекс до головного HTTP-маршруту](./wire-session-index-route.md) | wiring | maintainer | 4h | T2, T3, T5 | done | COMMIT |
| T7 | [Перевірити точність метаданих і межі приватності незалежно](./verify-metadata-privacy-and-accuracy.md) | tests | maintainer | 4h | T6 | done | COMMIT |
| T8 | [Виміряти затримку й перевірити індекс у браузері](./validate-latency-and-accessibility.md) | tests | maintainer | 4h | T6 | done | COMMIT |

**Total:** 8 задач, 32 години, близько 4 людино-днів. Size S; route standard.

## Implementation evidence

T1–T8 завершені; ворота T1–T7 `npm run verify` проходили відповідно 5/5, 8/8, 11/11, 13/13, 16/16, 17/17 і 18/18 тестів. Технічні ворота T8 також 18/18, p95 13.348334 ms; браузерна матриця й no-JS пройшли. 2026-11-29 отримано фактичні результати розробника: 3/3 правильні ID, явне підтвердження ≤30 секунд кожна спроба та 4/4 відповідності станів джерела. T8 закрито; обмеження повторного перегляду й self-reported часу записані. Повний звіт: [validation.md](../validation.md).

| Task | Implementation commit | Result |
|---|---|---|
| T1 | `f048a69` | метадані основних файлів |
| T2 | `f9c6721` | ізоляція відмов і діагностика |
| T3 | `a448574` | limit, похідні шляхи, порядок |
| T4 | `689b641` | повні безпечні поля |
| T5 | `1fa4664` | GET-форма й стани джерела |
| T6 | `a55db98` | композиція HTTP-маршруту |
| T7 | `cdf9acb` | незалежні докази точності й приватності |

Ці коміти містять `SDD-Task` у тілі повідомлення окремим абзацом, тому Git не розпізнає цей рядок як trailer поряд із фінальними `SDD-AC`. Checkpoint технічної перевірки додає коректний суцільний блок trailers для T1–T8 та зберігає цю таблицю простежуваності без переписування історії. T8 у checkpoint не позначена done.
