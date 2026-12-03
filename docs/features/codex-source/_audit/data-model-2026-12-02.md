---
status: Draft
owner: "maintainer"
reviewers: []
updated_at: "2026-12-02"
feature_size: "M"
---

# Data-model audit — codex-source

## Scope and inputs

Дата: 2026-12-02. Розмір M, маршрут standard із `.size` / `.route`.
Поверхні `backend-service`, `web-frontend` явно задані SAD.
Вихідний код перевірено відносно `2c7634a` на поточній гілці `codex/session-index`.
Сторонні локальні зміни залишено поза цим кроком.

Прочитано [spec §5–6.1](../spec.md), [SAD §4–6, §8](../sad.md),
[architecture-map](../../../architecture-map.md) — Conventions / Migrations і
Datastores, прийняті repo ADR-0001/0002/0006 та feature ADR-0003–0006.
Скаут прочитав фактичний доменний шар, точки інтеграції, helper/demo та структуру
синтетичних фікстур. Особисті домашні теки агентів і справжні транскрипти не читалися.
Проза нового документа відповідає українським сусіднім артефактам і AGENTS.md;
англомовні структурні заголовки та машинні ідентифікатори збережено.

## Output and migration inventory

- [data-model.md](../data-model.md): корені агрегатів, ER, поля/типи/nullability,
  ключі, представник Codex, переходи знімків, проєкція результату, браузерні версії,
  запити до RAM-структур і сценарії майбутніх синтетичних фікстур.
- Staged paths `docs/features/codex-source/migrations/<NN>_*.up.sql` / `.down.sql`:
  **немає, 0 пар**. Persistent schema change: **none**.
- Live `migrations/`: нічого не створено й не змінено.
- `_drift/*.sql`: немає, оскільки SQL-схеми й фактичного DDL drift немає.

Для SQL-змін міграції мають бути staged, ще не в live `migrations/`; `implement`
переносить їх туди з остаточними номерами. Тут staged-міграцій немає, тому
просування не потрібне. **Promote-time convention hint: N/A** — карта, package
і код не містять мігратора, SQL-схеми чи нумерації. Не обирали ні інструмента,
ні діалекту, ні номера міграції.

## Convention adherence

| Topic | Detected convention | Result |
|---|---|---|
| Storage | Зовнішні файли лише для читання; знімки тільки RAM | Збережено, без БД і дискового кешу |
| Naming / types | camelCase, JS plain-об'єкти, `Map`, функції | Збережено; SQL-типи не введено |
| Identity | `source.id`, Claude ID з імені файла без UUID-валідації; Codex UUID із дозволеного `payload.id` | Ключ рядка `(sourceId, sessionId)`; знімок додатково прив'язано до home за ADR-0004 |
| Audit / delete | Немає DB audit columns чи soft delete | Явні часи спроби/підтвердження; видалення рядка лише за повного успіху |
| Constraints / FK | Немає DB DEFAULT/CHECK/trigger/FK | Інваріанти plain-об'єктів і переходів, без DDL |
| Access | Синхронний `node:fs`, окремі адаптери, реєстрація на імпорті | Архітектурний поділ збережено |
| Dependencies | Тільки `express` | Нових залежностей немає |

Відхилень від погоджених конвенцій немає. Repo ADR-0006 описує майбутню
мемоізацію числової аналітики; знімки цієї фічі регулює feature ADR-0004:
частковість утримує непідтверджені рядки до повної перевірки, без TTL-пропуску
сканувань. Майбутній JSON-store власних назв з repo ADR-0002 не використовується.

## Drift detection

Фактичні об'єкти звірено із запланованою моделлю. Колонок БД немає;
`field-without-column`, `column-without-field`, `type-mismatch`,
`nullability-mismatch` щодо DDL — **N/A**, а не помилки міграції.

| Actual domain field / source | Planned mapping | Classification |
|---|---|---|
| `{ id, label, home }`, `lib/sources.js:12`, `lib/claude/index.js:15` | Зберегти поля, додати синхронний `scanSessions`; public descriptor лишається `{ id, label }` | Планове розширення контракту |
| `projectName`, `lib/claude/sessions.js:43`; `derivedPath`, `lib/session-index.js:23` | `projectPath` через чинний `derivedPath`, `projectPathKind: derived` | Планова спільна проєкція; Claude JSONL не відкривається |
| `sessionId: string`, `lib/claude/sessions.js:43` | Збережено без UUID-валідації Claude; Codex додає власний перевірений UUID | Планове додавання джерела |
| `sizeBytes`, `mtimeMs`: numbers, `lib/claude/sessions.js:44` | Типи збережено, метадані одного представника | Без type/nullability drift |
| `sessions`, `rootState`, `skippedFiles`, `lib/claude/sessions.js:6` | Збережено семантику, додано `complete` | Планове розширення звіту |
| `skippedProjects`, `lib/claude/sessions.js:6` | `skippedDirectories` у спільному звіті | Явне перейменування на межі адаптера |
| `limit`, `invalidLimit`, `lib/session-index.js:1` | Збережено 1–1000/default 50; додано вибір джерела | Без drift чинного ліміту |
| `total: number`, `lib/session-index.js:21` | `number \| null` для нового invalid-source стану; додано `shown`, `countsComplete` | Планове розширення nullability, не DDL mismatch |
| Немає знімків, `server.js:21` | `SourceSnapshot`, `verifiedAtMs`, `stale`, часи спроби/повноти | Запланований новий модуль `lib/session-state.js` |
| mtime / projectName / sessionId, `lib/session-index.js:19` | mtime / sourceId / sessionId | Свідома зміна сортування за AC-05 |

Відсутність `lib/codex/`, `lib/session-state.js`, браузерного polling і Codex
фікстур — очікувана незавершена реалізація, не структурний drift. У коментарі
`lib/sources.js:3` уже є описова розбіжність: він рекламує майбутні операції та
відсутність прямих імпортів, тоді як `server.js:4` прямо імпортує Claude. Це
попередній документаційний борг у коді, без SQL-виправлення; цей крок код не змінює.

Helper/demo зараз задають тільки Claude home. До підключення Codex реалізація
мусить явно задати обидва синтетичні home перед імпортом адаптерів. Це safety
prerequisite майбутньої інтеграції, не твердження про вже виконану ізоляцію Codex.

## Breaking changes and unresolved items

Breaking DDL, backfill та expand/backfill/contract — N/A. Новий спільний звіт,
перейменування проєкції й nullable-кількості потребують узгодженого оновлення
внутрішніх споживачів на стадії реалізації; точні публічні сигнатури та
HTTP/HTML-носії описує наступний `api`. Зміни джерел чи відновлення їхніх даних
при rollback не потрібні; RAM-стан зникає після рестарту.

Невирішених позначок TBD: **0**. Невирішених рішень моделі даних немає. Захист відкритого
файла, кросплатформні підміни, приватність, часова свіжість і навантаження
залишаються перевірками реалізації за SAD §10–11, а не доведеними властивостями
цього документа. Нових seed-даних чи test fixtures цей крок не генерував;
потрібні синтетичні набори перелічено в `data-model.md` для `implement`.

## Structural self-check

| Mandatory check | Verdict | Evidence |
|---|---|---|
| Naming | PASS | camelCase з чинного коду, явна таблиця відображення полів |
| Down reversibility | N/A | Немає DDL чи staged/live міграцій; джерела не змінюються |
| FK indexes | N/A | Немає SQL FK; кожна RAM-структура має Query it serves |
| Convention adherence | PASS | Read-only джерела, RAM-only знімки, без нових залежностей/DB |

Додатково: ER structural lint — **PASS**, 6 оголошених сутностей, 5 зв'язків,
коректні кардинальності та `type name`, оголошення перед зв'язками, замкнені
огорожі. Локальні `mmdc` і `node_modules/mermaid` відсутні: повний render-parse
не виконувався. Вхідні локальні посилання перевірено, шаблонних залишків немає.
Drift detection завершено: немає виправлень для `_drift/`.

## Repository verification

`rtk npm run verify` у sandbox: exit 1, **29 tests, 25 pass, 4 fail**.
HTTP-тести отримали `server.address() === null`; окрема перевірка loopback
listen підтвердила **EPERM**. Повторний запуск із дозволеним локальним тестовим
сервером: exit 0, **31 tests, 31 pass, 0 fail**, Node v22.23.1. `preverify`
зафіксував mtime шести наявних синтетичних файлів. Це перевірка чинного коду
перед документними комітами, а не проходження нових AC codex-source.
Лінтера й окремої build-команди в репозиторії немає; їх не запускали.

## Handoff

Наступний крок: `/sdd:api codex-source`. Маршрут standard; пропуск api не
застосовується: є новий контракт HTML-фрагментів і змінений спільний контракт
адаптерів. Відсутність SQL-міграцій не означає відсутності змін контракту.
