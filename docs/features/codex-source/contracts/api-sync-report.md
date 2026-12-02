---
status: Draft
owner: "maintainer"
reviewers: []
updated_at: "2026-12-02"
feature_size: "M"
---

# API sync report — codex-source

## Inputs and interface kind

Знайдено: `data-model.md`, `sad.md` (включно з усіма 7 sequenceDiagram §6),
`spec.md`, обидва CONTEXT.md, ADR-0001–0006 фічі та repo ADR-0003.
Розмір **M**, маршрут **standard** з `.size` / `.route`, без fallback.
`target_surfaces: [backend-service, web-frontend]` прочитано з SAD: контракт
HTTP у [openapi.yaml](openapi.yaml) описує серверний HTML для SCR-01.
Модель даних присутня; legal fast-lane skip не застосовується. Сутності —
plain-об’єкти в RAM, не SQL-таблиці; усі типи виведено з моделі, без міграцій.
Попереднього контракту не було; початкова версія `0.1.0`, без неявного bump.

## Derived surface and existing decisions

| Operation | Request / response | Story / sequence origin |
|---|---|---|
| `getSessionIndex` | `GET /?source=codex&limit=50`; повний HTML і нативна GET-форма | US-01–US-05; Detailed flow 1–5, Critical flow 1 |
| `refreshSessionIndex` | `GET /fragments/session-index?source=codex&limit=50`; один HTML-блок | US-01–US-05; Detailed flow 1–5, Critical flow 2 |

Точні маршрут фрагмента, імена атрибутів, HTTP-код невідомого джерела та
сигнатуру адаптера ця стадія фіксує за явним делегуванням ADR-0002/0005,
SAD §4 і data-model `SourceAdapter` / `BrowserView`. Це представлення вже
погоджених полів, без нових даних журналу. `Cache-Control: no-store` забезпечує
нову перевірку замість кешованої відповіді (AC-08, ADR-0005).
`source` — одиночне значення; повторений параметр вважається недопустимим
вибором, без неявного вибору першого. `limit` зберігає чинний `parseLimit`,
включно з відмовою від повторених і неканонічних значень.

| Generic skill default | Applicable project decision / resulting contract |
|---|---|
| BearerAuth / JWT | Пряма вимога AGENTS.md та spec §6.1: автентифікації немає. `security: []` глобально й на обох операціях; нових 401/403 немає. Відмова файлових прав — стан джерела, не HTTP-доступ користувача. |
| JSON resource + `{code, message, details?}` | Deviation by feature ADR-0002: обидві відповіді HTML. `400` невідомого джерела також HTML, з формою виправлення на повній сторінці. Відмова/частковість джерела і fallback ліміту — пояснення у `200`, без нового JSON-конверта. |
| Cursor wrapper / `after`, `before` | Spec AC-05/06 і data-model `IndexResult`: один спільний ліміт 1–1000, типово 50. Deviation by ADR-0002 для HTML-представлення; пагінація та нові поля курсорів не вводяться. |
| `/api/v1/...` | Чинний `/` і repo ADR-0003 зберігають SSR та стан у query. Deviation by feature ADR-0002: локальний маршрут фрагмента належить SCR-01, не новому програмному API; точне ім’я делеговано `api`. |
| Event / Idempotency-Key | N/A: SAD §6 Detailed flow 3 прямо визначає синхронні читання без worker/черги/зовнішнього актора. Polling браузера не є асинхронною доставкою подій; mutating endpoint немає, TTL і events.md не потрібні. |

Ці рішення вже мають джерела, тому не є новими нерозв’язаними drift findings.
Загальний шаблон skill не розширює продуктову поверхню. `/api/health`, статичні
ресурси та їхня чинна поведінка не змінюються цим контрактом. Внутрішні
`SourceSnapshot.homeKey`, Map, функції й початковий JSON не стають HTTP-полями.
`x-adapter-contract` фіксує `SourceAdapter.scanSessions(): SourceScanReport`;
приватний сканер Claude може зберегти наявну сигнатуру з файловим seam.

## Section A — field origins

`IndexResult`, `IndexRow` та `SourceStatus` — типи входу renderer у
`x-view-model`, а не JSON payload. Кореневі HTML-атрибути переносять ті самі
скаляри; вкладені рядки/стани рендеряться у текст і позначки. `generation`,
`acceptedVersion`, `transportStale` залишаються в браузері за `BrowserView`.
Висока впевненість означає явне поле моделі з відповідним типом/обмеженням;
HTML-носій і заголовок мають явне походження з ADR/AC, а не нову entity column.

| schema_path | origin | confidence |
|---|---|---|
| `getSessionIndex.query.source` | `data-model.md` → `IndexResult.selection`, spec AC-04/07; raw string до перевірки | high |
| `getSessionIndex.query.limit` | `data-model.md` → `IndexResult.limit`, `invalidLimit`; `lib/session-index.js:parseLimit` збережено | high |
| `getSessionIndex.selection` | `data-model.md` → `IndexResult.selection` | high |
| `getSessionIndex.invalidSource` | `data-model.md` → `IndexResult.invalidSource` | high |
| `getSessionIndex.limit` | `data-model.md` → `IndexResult.limit` | high |
| `getSessionIndex.invalidLimit` | `data-model.md` → `IndexResult.invalidLimit` | high |
| `getSessionIndex.sessions` | `data-model.md` → `IndexResult.sessions` | high |
| `getSessionIndex.total` | `data-model.md` → `IndexResult.total` | high |
| `getSessionIndex.shown` | `data-model.md` → `IndexResult.shown` | high |
| `getSessionIndex.countsComplete` | `data-model.md` → `IndexResult.countsComplete` | high |
| `getSessionIndex.sources` | `data-model.md` → `IndexResult.sources` | high |
| `getSessionIndex.runId` | `data-model.md` → `IndexResult.runId` | high |
| `getSessionIndex.revision` | `data-model.md` → `IndexResult.revision` | high |
| `getSessionIndex.generatedAtMs` | `data-model.md` → `IndexResult.generatedAtMs` | high |
| `getSessionIndex.sessions[].sourceId` | `data-model.md` → `VerifiedSession.sourceId` | high |
| `getSessionIndex.sessions[].sessionId` | `data-model.md` → `VerifiedSession.sessionId` | high |
| `getSessionIndex.sessions[].projectPath` | `data-model.md` → `VerifiedSession.projectPath` | high |
| `getSessionIndex.sessions[].projectPathKind` | `data-model.md` → `VerifiedSession.projectPathKind` | high |
| `getSessionIndex.sessions[].sizeBytes` | `data-model.md` → `VerifiedSession.sizeBytes` | high |
| `getSessionIndex.sessions[].mtimeMs` | `data-model.md` → `VerifiedSession.mtimeMs` | high |
| `getSessionIndex.sessions[].verifiedAtMs` | `data-model.md` → `VerifiedSession.verifiedAtMs` | high |
| `getSessionIndex.sessions[].stale` | `data-model.md` → `VerifiedSession.stale` | high |
| `getSessionIndex.sessions[].recentlyModified` | `data-model.md` → `IndexResult.sessions / recentlyModified` | high |
| `getSessionIndex.sources[].sourceId` | `data-model.md` → `IndexResult / SourceStatus.sourceId` | high |
| `getSessionIndex.sources[].label` | `data-model.md` → `SourceAdapter.label + IndexResult / SourceStatus` | high |
| `getSessionIndex.sources[].rootState` | `data-model.md` → `IndexResult / SourceStatus.rootState` | high |
| `getSessionIndex.sources[].complete` | `data-model.md` → `IndexResult / SourceStatus.complete` | high |
| `getSessionIndex.sources[].skippedFiles` | `data-model.md` → `IndexResult / SourceStatus.skippedFiles` | high |
| `getSessionIndex.sources[].skippedDirectories` | `data-model.md` → `IndexResult / SourceStatus.skippedDirectories` | high |
| `getSessionIndex.sources[].attemptedAtMs` | `data-model.md` → `IndexResult / SourceStatus.attemptedAtMs` | high |
| `getSessionIndex.sources[].lastCompleteAtMs` | `data-model.md` → `IndexResult / SourceStatus.lastCompleteAtMs` | high |
| `getSessionIndex.sources[].knownCount` | `data-model.md` → `IndexResult / SourceStatus.knownCount` | high |
| `getSessionIndex.sources[].staleCount` | `data-model.md` → `IndexResult / SourceStatus.staleCount` | high |
| `refreshSessionIndex.query.source` | `data-model.md` → `IndexResult.selection`, spec AC-04/07; raw string до перевірки | high |
| `refreshSessionIndex.query.limit` | `data-model.md` → `IndexResult.limit`, `invalidLimit`; `lib/session-index.js:parseLimit` збережено | high |
| `refreshSessionIndex.selection` | `data-model.md` → `IndexResult.selection` | high |
| `refreshSessionIndex.invalidSource` | `data-model.md` → `IndexResult.invalidSource` | high |
| `refreshSessionIndex.limit` | `data-model.md` → `IndexResult.limit` | high |
| `refreshSessionIndex.invalidLimit` | `data-model.md` → `IndexResult.invalidLimit` | high |
| `refreshSessionIndex.sessions` | `data-model.md` → `IndexResult.sessions` | high |
| `refreshSessionIndex.total` | `data-model.md` → `IndexResult.total` | high |
| `refreshSessionIndex.shown` | `data-model.md` → `IndexResult.shown` | high |
| `refreshSessionIndex.countsComplete` | `data-model.md` → `IndexResult.countsComplete` | high |
| `refreshSessionIndex.sources` | `data-model.md` → `IndexResult.sources` | high |
| `refreshSessionIndex.runId` | `data-model.md` → `IndexResult.runId` | high |
| `refreshSessionIndex.revision` | `data-model.md` → `IndexResult.revision` | high |
| `refreshSessionIndex.generatedAtMs` | `data-model.md` → `IndexResult.generatedAtMs` | high |
| `refreshSessionIndex.sessions[].sourceId` | `data-model.md` → `VerifiedSession.sourceId` | high |
| `refreshSessionIndex.sessions[].sessionId` | `data-model.md` → `VerifiedSession.sessionId` | high |
| `refreshSessionIndex.sessions[].projectPath` | `data-model.md` → `VerifiedSession.projectPath` | high |
| `refreshSessionIndex.sessions[].projectPathKind` | `data-model.md` → `VerifiedSession.projectPathKind` | high |
| `refreshSessionIndex.sessions[].sizeBytes` | `data-model.md` → `VerifiedSession.sizeBytes` | high |
| `refreshSessionIndex.sessions[].mtimeMs` | `data-model.md` → `VerifiedSession.mtimeMs` | high |
| `refreshSessionIndex.sessions[].verifiedAtMs` | `data-model.md` → `VerifiedSession.verifiedAtMs` | high |
| `refreshSessionIndex.sessions[].stale` | `data-model.md` → `VerifiedSession.stale` | high |
| `refreshSessionIndex.sessions[].recentlyModified` | `data-model.md` → `IndexResult.sessions / recentlyModified` | high |
| `refreshSessionIndex.sources[].sourceId` | `data-model.md` → `IndexResult / SourceStatus.sourceId` | high |
| `refreshSessionIndex.sources[].label` | `data-model.md` → `SourceAdapter.label + IndexResult / SourceStatus` | high |
| `refreshSessionIndex.sources[].rootState` | `data-model.md` → `IndexResult / SourceStatus.rootState` | high |
| `refreshSessionIndex.sources[].complete` | `data-model.md` → `IndexResult / SourceStatus.complete` | high |
| `refreshSessionIndex.sources[].skippedFiles` | `data-model.md` → `IndexResult / SourceStatus.skippedFiles` | high |
| `refreshSessionIndex.sources[].skippedDirectories` | `data-model.md` → `IndexResult / SourceStatus.skippedDirectories` | high |
| `refreshSessionIndex.sources[].attemptedAtMs` | `data-model.md` → `IndexResult / SourceStatus.attemptedAtMs` | high |
| `refreshSessionIndex.sources[].lastCompleteAtMs` | `data-model.md` → `IndexResult / SourceStatus.lastCompleteAtMs` | high |
| `refreshSessionIndex.sources[].knownCount` | `data-model.md` → `IndexResult / SourceStatus.knownCount` | high |
| `refreshSessionIndex.sources[].staleCount` | `data-model.md` → `IndexResult / SourceStatus.staleCount` | high |

| `getSessionIndex.text/html` | Feature ADR-0002, repo ADR-0003; `IndexResult` → renderer → повний документ | high (explicit ADR) |
| `refreshSessionIndex.text/html` | Feature ADR-0002/0005; `IndexResult` → той самий renderer → один блок | high (explicit ADR) |
| `getSessionIndex.Cache-Control` | Spec AC-08, ADR-0005: поточна перевірка, без кешованих відповідей | high (explicit requirement) |
| `refreshSessionIndex.Cache-Control` | Spec AC-08, ADR-0005: кожний цикл формує поточний результат | high (explicit requirement) |

Носії скалярів, перелічені в `x-html-contract.attributes`, мають рівно ті самі
origins обох операцій: `selection`, `invalidSource`, `limit`, `invalidLimit`,
`total`, `shown`, `countsComplete`, `runId`, `revision`, `generatedAtMs`.
`section#session-index-result`, назви атрибутів і нативна форма — статична
структура протоколу з ADR-0002/0005, без додаткових полів джерел. Приклади
синтетичні: `test-run-a`, UUID із повторюваними цифрами, `/workspace/test-project`.

## Section B — drift findings

| Check | Result | Evidence |
|---|---|---|
| Endpoint ↔ data-model (core) | ✓ | Обидві операції читають `IndexResult`, `IndexRow`, `SourceStatus`; таблиця origins покриває кожне поле кожної операції. Внутрішні агрегати обслуговують ці читання, без окремих endpoints. |
| Error code ↔ repo definition (core) | ✓ (N/A for JSON codes) | Окремого реєстру кодів у `lib/` / `server.js` немає. Репозиторій використовує `throw new Error()` для порушень внутрішнього контракту, а очікувані файлові помилки перетворює на `rootState`/лічильники. За ADR-0002 контракт зберігає HTML; нові машинні коди чи JSON Error не пропонуються. `400` — невідомий вибір; відмова файлових прав не стає 403. |
| Validation ↔ constraint (core) | ✓ | Ефективний limit 1–1000 / default 50, nullable selection/counts/status times, source enums, безпечна revision, точність mtime, умовний UUID тільки Codex. Немає вигаданих maxLength, TTL, UUID-обмеження Claude чи нових полів журналу. |
| OpenAPI ↔ sequence (supporting) | ✓ | Усі 7 sequenceDiagram звірено за гілками; деталізація нижче. Polling — звичайний GET, без async actor чи мутації. |

### Acceptance coverage (back-feed)

Кожна операція має всі 5 історій та ≥1 AC (машинні `x-user-stories` і
`x-acceptance-criteria`). Спільний renderer переносить інваріанти читання,
приватності та станів і на сторінку, і на фрагмент. Браузерні AC не видаються
за доведені серверним HTTP-статусом: правила застосування містяться в
`x-html-contract.application`, реалізаційні перевірки лишаються попереду.

| AC | Operation / outcome | Source / rule |
|---|---|---|
| AC-01 | `getSessionIndex` / `refreshSessionIndex` 200 | Flow 1; джерело, повний ID, проєкт, байти, UTC, походження шляху |
| AC-02 | обидві 200 | Flow 1/4; один представник Codex, той самий файл для cwd/байтів/часу, незалежні джерела, stale за непідтвердження |
| AC-03 | обидві 200 | Flow 1; звичайні сесії, виключення архіву/службових різновидів, невідомий різновид дає частковість |
| AC-04 | обидві 200 | Flow 2; source у GET-формі/URL, типово all, стани всіх джерел |
| AC-05 | обидві 200 | Flow 2; сортування до limit, стабільний tie-break, total/shown |
| AC-06 | обидві 200 | Flow 2; відсутній limit → 50 без помилки, непридатний → 50 з invalidLimit; повний HTML має приклад fallback |
| AC-07 | обидві 400 | Flow 2/3; null selection/counts, sessions=[], пояснення й допустимі варіанти, сканування/polling не запускається |
| AC-08 | обидві 200 / прийнятий фрагмент | Flow 3/4; актуальний вибір, видалення лише після повного успіху, no-store; вимога ≤5 секунд лишається обов’язковою |
| AC-09 | обидві 200 | Flow 3; recentlyModified переобчислюється за 0–60000 мс, майбутній час виключено |
| AC-10 | сторінка 200 / фрагмент 200 | Flow 3; нативна форма без JS, 0 нових прихованих циклів, негайний запит після повернення, ≤5 секунд |
| AC-11 | сторінка 200 задає версію / фрагмент 200 може бути відкинуто | Flow 3; generation у замиканні, selection/limit, runId/revision, атомарна заміна |
| AC-12 | обидві 200 зі станом unavailable | Flow 4/5; незалежність джерел, без обходу файлових прав чи твердження про порожнечу |
| AC-13 | обидві 200 | Flow 4; missing, unavailable, available+complete+0 відрізняються, null до спроби |
| AC-14 | обидві 200 зі станом partial | Flow 1/4/5; окремі лічильники, невідома кількість у теці, merge stale, неповні відомі кількості; приклад PartialFragment |
| AC-15 | обидві 200 зі станом збою джерела / збій отримання фрагмента | Flow 3/4; збереження рядків і verifiedAtMs; transportStale не переписує блок/час, звичайний цикл відновлює показ |
| AC-16 | обидві 200 після безпечного сканування/екранування | Flow 5; сторонні дані недоступні, cwd інертний, тип/належність відкритого файла перевіряються до читання |
| AC-17 | обидві 200 / 400 | Flow 5; лише погоджена проєкція, без сирих помилок/журналів, записів, зовнішніх передач; початковий запис обмежений spec §6.1 |

### Sequence branches (back-feed)

Однакові наслідки кількох внутрішніх гілок свідомо мають один HTTP-статус:
окремий `responses` запис на кожний файл/стан суперечив би незалежності джерел.
Нижче кожна група явно прив’язана до HTML-результату або дії браузера.

| Sequence / branches | Contract outcome |
|---|---|
| Critical flow 1: невідоме / допустиме джерело | Сторінка 400 / 200; ті самі правила Detailed flow 2 |
| Critical flow 2: повно / частково / missing або unavailable; відповідь / транспортний збій; поточна / стара | Фрагмент 200 з незалежними станами; application приймає/відкидає або ставить transportStale без зміни попереднього блока |
| Detailed flow 1: архів/стиснений поза зрізом; Claude; Codex | 200 без виключених записів; Claude лише metadata, Codex лише погоджений початок |
| Flow 1: непридатне ім’я/розташування; підтримуваний кандидат | 200 з частковістю/пропуском або перевіреним кандидатом |
| Flow 1: непридатне читання/рядок/метадані; subagent/internal; звичайний різновид | 200 зі skippedFiles; виключення без помилкового пропуску; унікальний перевірений рядок відповідно |
| Flow 2: невідоме / допустиме чи відсутнє джерело | 400 без сканування/рядків/кількостей/polling; 200 з вибраним набором |
| Flow 2: limit відсутній / допустимий / непридатний | 200 з 50 без помилки / точним limit / 50 та поясненням |
| Flow 3: JS вимкнено / ввімкнено | Сторінка і форма 200 без JS / запити фрагмента за application |
| Flow 3: прихована / видима вкладка | Немає нового запиту / наступний GET після паузи; повернення — одразу після активного запиту |
| Flow 3: вікно mtime 0–60 / майбутнє або старіше | 200 з recentlyModified=true / false; не стан агента |
| Flow 3: результат отримано / не отримано | Перевірити HTML 200 / зберегти блок і час, transportStale; не змінювати нечинний перегляд |
| Flow 3: чинний і не старіший / попередній або старіший | Атомарно застосувати / відкинути; новий runId починає нову послідовність |
| Flow 4: повна перевірка з рядками / порожня | 200, replace зі stale=false / повне очищення й підтверджена порожнеча |
| Flow 4: доступний, але частковий | 200, merge перевірених і stale; окремо файли/теки; невідома кількість не вигадується |
| Flow 4: корінь missing / немає прав / інший збій | 200 з missing / unavailable / безпечною діагностикою невдалої перевірки; інше джерело перевіряється |
| Flow 4: попередні рядки є / немає | 200 зі stale та старими verifiedAtMs / без вигаданих рядків, але з поясненням |
| Flow 5: поза джерелом/недопустиме посилання / допустимий кандидат | 200 після відхилення стороннього доступу за правилами звіту / перевірені метадані |
| Flow 5: Claude / Codex; відкритий файл не підтверджений / підтверджений | 200 після metadata-only Claude / відмови читання й пропуску / обмеженого початкового читання Codex |
| Flow 5: непридатний перший рядок чи метадані / придатний запис | 200 з частковим пропуском / дозволеною проєкцією, без пошуку іншого запису |
| Flow 5: розмітка/керувальні символи / звичайний текст | 200 з інертним серверно екранованим текстом у всіх місцях, включно з атрибутами/підказками |

`opt`-гілки зміни вибору, приховування, повторного відкриття та відновлення
покрито нативною формою, generation, правилами видимості й звичайною повторною
перевіркою. Вони не створюють інших endpoints. Додаткових error/auth responses
без гілки у §6 немає: неуспішний HTTP чи непридатне тіло на транспорті —
«отримати результат не вдалося» Flow 3, без обіцянки спеціального серверного
JSON для мережевого збою. Загальний збій адаптера поглинає координатор і
пояснює стан конкретного джерела; він не перетворює справне джерело на помилку.

**Open Questions:** 0 нових; orphan operations / orphan sequences / uncovered
AC / unresolved core findings: 0. Upstream-артефакти не змінено. Структурний
self-check цього skill — двобічна drift-перевірка вище: **4/4 pass** з явними
проектними відхиленнями від універсального шаблону, а не підтвердженням
реалізації нової фічі. Наявний security review до implement і часові вимірювання
з SAD §10/11 залишаються обов’язковими.

## Validation

Перевірки від 2026-12-02:

- YAML parse через наявний Ruby/Psych: **PASS**; файл перечитано з диска.
- Структурна перевірка контракту: **PASS** — 2 GET-операції, 42 локальні `$ref`
  розв’язуються, 6 HTML-прикладів мають один належний корінь, обов’язкові
  атрибути та правильну наявність/відсутність форми; inline scripts/handlers немає.
- Field-origin coverage: **66/66** рядків model/query для обох операцій,
  додатково 4 рядки для HTML-носіїв і Cache-Control; AC coverage **17/17**.
- Schema smoke check: **PASS** — 3 синтетичні проєкції та 5 неправильних
  граничних значень перевірено на описані типи/обмеження. Це вибіркова
  структурна перевірка, не повна JSON Schema/OpenAPI-валідація.
- `git diff --check`: exit **0**.
- Перший `npm run verify` у sandbox: exit **1**, **29 tests, 25 pass, 4 fail**.
  HTTP-тести не змогли отримати адресу сервера; окремий мінімальний listen
  підтвердив **EPERM 127.0.0.1**. Це обмеження sandbox, без змін тестів.
- Повторний `npm run verify` з дозволеним локальним listen: exit **0**,
  **31 tests, 31 pass, 0 fail**, Node **v22.23.1**. `preverify` зафіксував mtime
  6 синтетичних журналів. Повтор перед другим документним комітом: exit **0**,
  **31 tests, 31 pass, 0 fail**.

Це регресійна перевірка чинного репозиторію, без реалізації codex-source:
нові AC, фрагментний маршрут, polling, часові NFR і security review ще не
підтверджені runtime-тестами. Справжні домашні теки агентів не читались.
Повного Spectral lint **не виконано**: локального `spectral` немає, нові
залежності не додаються.
Рекомендована додаткова команда за наявного інструмента:
`spectral lint docs/features/codex-source/contracts/openapi.yaml`.
Підключення нового lint-інструмента до `verify` потребувало б окремого рішення
про залежність; чинний test target ця документна стадія не змінює.
