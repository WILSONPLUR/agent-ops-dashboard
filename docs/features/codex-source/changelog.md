# Changelog — codex-source

## codex-source — спільний живий індекс Claude Code і Codex

**What:** Головна сторінка показує локальні сесії Claude Code, Codex CLI та застосунку Codex в одному індексі. Можна вибрати джерело й ліміт рядків; видима вкладка оновлюється автоматично. Для кожного джерела окремо показано повний, частковий, порожній або недоступний стан, а непідтверджені після збою рядки мають позначку застарілості.

**Why:** Розробнику потрібен один актуальний перелік розмов без відкриття журналів і без втрати доступних даних, коли одне джерело дає збій ([spec §1–2](spec.md)). [ADR-0006](adr/0006-validate-and-collapse-codex-rollouts-inside-the-adapter.md) закріплює одну розмову Codex як один рядок; [ADR-0004](adr/0004-keep-verified-session-snapshots-per-source-in-memory.md) зберігає останні перевірені дані за джерелом, а [ADR-0005](adr/0005-poll-visible-index-views-with-version-guards.md) визначає безпечне автооновлення видимого перегляду.

**How to use:** Запустіть `npm run demo` для синтетичних сесій і відкрийте `http://127.0.0.1:4180/`. Форма **Source** обирає всі джерела, Claude Code або Codex; **Rows** приймає ціле число від 1 до 1000. **Show** і **Refresh** працюють без JavaScript. Контракт сторінки та фрагмента описано в [OpenAPI](contracts/openapi.yaml).

**Operational notes:**

- Migration: немає; фіча не додає базу даних чи запис у домашні теки агентів.
- Feature flag / config: прапорця немає. `CLAUDE_HOME` і `CODEX_HOME` можна явно задати для локального запуску; `npm run demo` сам задає обидві синтетичні теки.
- Rollback: поверніть попередню версію застосунку; міграції та очищення даних не потрібні.

**Acceptance criteria delivered:** AC-01–AC-17 ([spec §5](spec.md#5-acceptance-criteria)); фінальні ворота й перевірка запущеного demo наведені в [PR body](pr-body.md).
