# Tracker — codex-source

> Стани задач epic; `implement` оновлює Status і Step разом із кожною задачею.
> Status: `todo` · `in_progress` · `blocked` · `review` · `done`.
> Step: `SELECT` · `RED` · `GREEN` · `REFACTOR` · `GATE` · `REVIEW` · `COMMIT`; `—` до початку. У blocked — причина в Step.
> [Epic і DAG](./_epic.md) · [tasks.json](../tasks.json). M / standard, без фіксованого дедлайну чи бюджету.

| # | Task | Layer | Owner | Estimate | Blocked by | Status | Step |
|---|---|---|---|---|---|---|---|
| T1 | [Перевірити безпечний файловий доступ до реалізації](./security-preflight.md) | docs | maintainer | 4h | — | done | COMMIT |
| T2 | [Ізолювати обидві синтетичні домашні теки](./synthetic-homes.md) | wiring | maintainer | 4h | T1 | done | COMMIT |
| T3 | [Додати спільний звіт реєстру й адаптера Claude](./shared-scan-report.md) | infra | maintainer | 5h | T2 | done | COMMIT |
| T4 | [Прочитати лише дозволений початковий запис Codex](./bounded-session-meta.md) | infra | maintainer | 6h | T2 | done | COMMIT |
| T5 | [Зареєструвати Codex і вибрати представника розмови](./codex-scan.md) | infra | maintainer | 6h | T3, T4 | done | COMMIT |
| T6 | [Зберегти незалежні перевірені знімки джерел у RAM](./source-snapshots.md) | app | maintainer | 6h | T3 | done | COMMIT |
| T7 | [Підготувати вибір, глобальний порядок і свіжість індексу](./index-projection.md) | domain | maintainer | 4h | T3 | done | COMMIT |
| T8 | [Зібрати SCR-01 із формою й узгодженим HTML-блоком](./index-html.md) | ui | maintainer | 6h | T7 | done | COMMIT |
| T9 | [Показати незалежні стани джерел і застарілі рядки](./source-state-html.md) | ui | maintainer | 5h | T6, T8 | done | COMMIT |
| T10 | [Підключити обидва джерела до сторінки й HTML-фрагмента](./http-composition.md) | ports | maintainer | 6h | T5, T6, T7, T9 | done | COMMIT |
| T11 | [Перевірити належність і версію HTML-фрагмента](./fragment-guards.md) | ui | maintainer | 6h | T10 | done | COMMIT |
| T12 | [Оновлювати видиму вкладку послідовними запитами](./visible-refresh.md) | ui | maintainer | 6h | T11 | done | COMMIT |
| T13 | [Перевірити приватність і матрицю файлових відмов наскрізно](./privacy-failure-acceptance.md) | tests | maintainer | 6h | T12 | done | COMMIT |
| T14 | [Перевірити SCR-01 та свіжість у справжньому браузері](./browser-acceptance.md) | tests | maintainer | 8h | T12 | blocked | GATE — native hidden state unavailable in isolated Chrome |
| T15 | [Виміряти повну відповідь на 1000 сесій двох джерел](./latency-acceptance.md) | tests | maintainer | 4h | T12 | done | COMMIT |
| T16 | [Оновити документацію запуску й докази перевірок](./operating-docs.md) | docs | maintainer | 2h | T13, T14, T15 | blocked | dep T14 — native hidden browser acceptance unverified |

**Total:** 16 задач, 84 год ≈ 10.5 людино-днів; кожна ≤1 робочого дня.
