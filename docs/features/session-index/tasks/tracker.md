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
| T8 | [Виміряти затримку й перевірити індекс у браузері](./validate-latency-and-accessibility.md) | tests | maintainer | 4h | T6 | todo | — |

**Total:** 8 задач, 32 години, близько 4 людино-днів. Size S; route standard.
