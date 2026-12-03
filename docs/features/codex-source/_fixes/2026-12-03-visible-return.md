---
slug: codex-source
date: 2026-12-03
triage: regression
acs: [AC-10]
commit: 3e9e39d
recurrence_of: none
---

# Fix: visible return waits behind an old request

## Symptom

Коли вкладка знову стає видимою під час затриманого запиту, очікується актуальний перегляд протягом 5 секунд, але новий запит чекає завершення старого, яке може тривати до 10 секунд. Дефект стосується кожного видимого індексу за цієї послідовності.

## Root cause

`createRefreshLoop()` позначав повтор як `immediate`, але серіалізував його за активним запитом. `visibilityChanged()` не скасовував запит, а HTTP timeout становив 10 секунд. Попередній unit-тест очікував саме серіалізацію й не перевіряв межу повернення після затриманого запиту.

## The pinning test

Unit: `AC-10: returning to a visible tab starts a fresh request while the old one is held` у `test/session-index-client.test.js`. Перший запуск RED: `return must not wait for the held request` — `1 !== 2`. Тест також перевіряє, що запізніла стара відповідь не замінює нову. Browser check запускає подію повернення за затриманого запиту й вимірює час; це не доказ справжнього hidden state.

## Spec patch

Немає: AC-10 уже вимагає відновлення актуального перегляду протягом 5 секунд після повернення. Формулювання перевірено повторно.

## Follow-ups

- Закрити native hidden/return acceptance у браузері, який справді повідомляє `document.visibilityState="hidden"` для фонової вкладки.
