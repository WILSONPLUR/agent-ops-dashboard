---
slug: codex-source
date: 2026-12-03
triage: regression
acs: [AC-15]
commit: 3e9e39d
recurrence_of: none
---

# Fix: incomplete fragment replaces verified result

## Symptom

Коли відповідь містить лише `<section id="session-index-result">` із коректними атрибутами метаданих, очікується збереження попереднього перевіреного блока й попередження, але порожній блок замінює його.

## Root cause

`createFragmentGuard.accept()` перевіряв атрибути кореня й дозволені HTML-теги, але не наявність підсумку, станів джерел і показаних рядків. Unit-фікстура також була порожнім коренем, тому тест не відрізняв повний фрагмент від неповного.

## The pinning test

Unit: `AC-15: metadata-correct but empty fragment preserves the verified result` у `test/session-index-client.test.js`. Перший запуск RED: `Expected values to be strictly equal: true !== false`. Оновлений browser check перевіряє те саме через справжній DOM parser і збереження вузла результату.

## Spec patch

Немає: AC-15 уже вимагає зберігати останні перевірені дані після збою отримання нового результату. Формулювання перевірено повторно.

## Follow-ups

- Немає.
