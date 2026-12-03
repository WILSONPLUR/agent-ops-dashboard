## Summary

Додає до локального індексу сесії Claude Code, Codex CLI та застосунку Codex, вибір джерела й ліміту, автооновлення видимої вкладки та незалежні стани джерел. Дані журналів залишаються на машині й читаються лише в межах [погодженого контракту](docs/features/codex-source/spec.md#61-security--privacy). [Специфікація](docs/features/codex-source/spec.md) і [changelog](docs/features/codex-source/changelog.md) описують доставлений M-зріз.

## Acceptance criteria

- AC-01–AC-03 — спільний індекс, одна розмова на рядок у межах джерела, виключення архіву та субагентів.
- AC-04–AC-07 — вибір джерела, глобальний порядок і ліміт, пояснення неправильного ліміту або джерела.
- AC-08–AC-11 — оновлення видимого перегляду, ознака зміни журналу за 0–60 секунд, пауза прихованої вкладки та захист від запізнілих відповідей.
- AC-12–AC-15 — незалежні відмови, стани missing/empty/unavailable/partial і збереження останніх перевірених рядків.
- AC-16–AC-17 — ізоляція домашніх тек, безпечний HTML і закритий перелік прочитаних метаданих без тексту розмов.

## Design

- Spec: [spec.md](docs/features/codex-source/spec.md)
- Architecture: [sad.md](docs/features/codex-source/sad.md)
- Decisions: [ADR-0002](docs/features/codex-source/adr/0002-render-index-updates-as-server-html-fragments.md), [ADR-0004](docs/features/codex-source/adr/0004-keep-verified-session-snapshots-per-source-in-memory.md), [ADR-0005](docs/features/codex-source/adr/0005-poll-visible-index-views-with-version-guards.md), [ADR-0006](docs/features/codex-source/adr/0006-validate-and-collapse-codex-rollouts-inside-the-adapter.md)
- Data model: [data-model.md](docs/features/codex-source/data-model.md) — без міграції
- API: [openapi.yaml](docs/features/codex-source/contracts/openapi.yaml)
- Review: [PASS](docs/features/codex-source/_review/review-2026-12-03.md)

## Tasks (SDD-Task trailers)

- `fae2356` — T14, початкова browser acceptance; подальші виправлення й закриття наведені у [validation.md](docs/features/codex-source/validation.md).
- `36618d2` — T15, вимірювання 500 Claude + 500 Codex.
- `c7f7224` — T16, початкові операційні докази.
- `dca1e9f` — T14, native Safari hidden/return.
- `2763ac6` — T16, завершення browser acceptance та документації.

## Verification

- Unit / HTTP gate: `npm run verify` через RTK з доступом до loopback — **71 pass, 0 fail**, 2026-12-03. Окремих lint, vet і Docker gate у репозиторії немає.
- Browser: [validation.md](docs/features/codex-source/validation.md) фіксує Chrome DOM/refresh acceptance і два 10-секундні native Safari hidden сценарії: 0 нових запитів у hidden, новий рядок за 6 мс після повернення.
- Load: 30 повних HTTP-відповідей для 500 Claude + 500 Codex; p95 275,353916 мс зафіксовано у [validation.md](docs/features/codex-source/validation.md). Це вимірювання для синтетичного набору й зазначеного середовища.
- Ran the feature: `npm run demo` на обох синтетичних home; AC-01/02 — 8 рядків (6 Claude, 2 Codex), однаковий ID зберігся окремо за джерелом, проєкт Codex взято з новішого перевіреного файла; AC-04/05 — вибір Claude дав 6 рядків, Codex із лімітом 1 дав 1 із 2; AC-06 — дробовий ліміт застосував типові 50 із поясненням; AC-07 — невідоме джерело повернуло HTTP 400 без рядків; AC-14 — Codex показав partial result і 1 пропущений файл. HTML-фрагмент повернув поточний вибір Codex.

## Operational notes

- Migration: немає. Нових залежностей і feature flag немає.
- Config: `CLAUDE_HOME` / `CODEX_HOME` для локального запуску; `npm run demo` сам задає синтетичні fixtures.
- Rollback: повернути попередній deploy/commit; міграції та очищення даних не потрібні.
