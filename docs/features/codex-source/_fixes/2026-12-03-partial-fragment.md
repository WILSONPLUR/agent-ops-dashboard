---
slug: codex-source
date: 2026-12-03
triage: regression
acs: [AC-15]
commit: dd7ade9
recurrence_of: _fixes/2026-12-03-incomplete-fragment.md
---

# Fix: partially incomplete fragment replaces verified result

## Symptom

Коли новий HTML-фрагмент має правильні метадані й загальні тексти, але порожню клітинку рядка, пропущений стан джерела або відсутній час результату, попередній перевірений блок має зберегтися з попередженням. Попередня перевірка структури приймала такий фрагмент і замінювала блок для будь-якого перегляду.

## Root cause

`completeTree()` у `public/session-index.js` перевіряв наявність підсумку, двох назв джерел і кількість `<td>`, але не значення клітинок, діагностику джерел, заголовки таблиці й завершальний час. Попередній тест закріпив лише повністю порожній `<section>`, тому частково обрізаний фрагмент лишився непоміченим. HTML parser міг автоматично закрити незавершений корінь; час в іншому місці блока міг помилково задовольнити перевірку завершального часу.

## The pinning test

Unit: `AC-15: a fragment with empty row cells or no result time preserves verified data`, `AC-15: a fragment missing source diagnostics preserves verified data` і `AC-15: a footer without its own time preserves verified data` у `test/session-index-client.test.js`. Кожен новий варіант дав GOOD RED на твердженні відхилення: `Expected values to be strictly equal: true !== false`. Оновлений `test/session-index-browser.check.js` перевіряє порожню клітинку, відсутній завершальний абзац або лише його `<time>`, пропущену діагностику й незакритий корінь у справжньому DOM; усі зберігають перевірений блок.

## Spec patch

Немає: AC-15 уже вимагає збереження останніх перевірених даних, коли новий результат не отримано. Формулювання перевірено повторно.

## Follow-ups

- Native hidden/return acceptance AC-10 лишається відкритим у T14.
