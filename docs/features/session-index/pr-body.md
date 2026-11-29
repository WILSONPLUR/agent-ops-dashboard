## Summary

Головна сторінка тепер показує індекс сесій Claude Code з усіх доступних проєктів: повні ID, проєкти, похідні шляхи, байти й UTC-час зміни, найновіші першими. GET-форма керує кількістю рядків, а окремі повідомлення пояснюють порожнє, недоступне та частково доступне джерело. Це погоджений S-зріз із [spec](docs/features/session-index/spec.md), route standard; ширший аналітичний дашборд лишається майбутньою роботою.

## Acceptance criteria

- AC-01 — повні метадані кожного рядка та кількість показаних/доступних сесій.
- AC-02 — лише прямі звичайні JSONL; вкладення, сторонні файли й посилання не враховуються.
- AC-03 — початкове імʼя проєкту й позначений похідний шлях без обʼєднання проєктів.
- AC-04 — спільний повторюваний порядок за спаданням mtime до застосування ліміту.
- AC-05 — типово 50, допустимо 1–1000; вибір зберігається в URL.
- AC-06 — некоректні й повторені значення дають 50 та пояснення.
- AC-07 — відсутній корінь і доступне порожнє джерело мають різні пояснення.
- AC-08 — часткові відмови зберігають доступні рядки й точні окремі лічильники пропусків.
- AC-09 — заборона ОС не обходиться, права не змінюються, сирі помилки не розкриваються.
- AC-10 — новий запит відображає завершені зміни; зникнення файла ізольовано.
- AC-11 — лише метадані, без читання журналів, записів джерела й передачі розмов.
- AC-12 — недовірені назви лишаються текстом та не змінюють DOM.
- AC-13 — каркас, тема, health, CSP і loopback збережені; список і GET-форма працюють без JS.

## Design

- Spec: [docs/features/session-index/spec.md](docs/features/session-index/spec.md).
- Architecture: [docs/features/session-index/sad.md](docs/features/session-index/sad.md), потоки F1–F3, інлайнований GET-контракт.
- Decisions: [ADR-0001 — єдиний звіт метаданих і діагностики](docs/features/session-index/adr/0001-return-metadata-and-diagnostics-in-one-report.md), [ADR-0002 — явний імпорт Claude-сканера](docs/features/session-index/adr/0002-import-the-claude-scanner-explicitly.md), [загальна межа приватності](docs/adr/0001-read-only-agent-home-closed-field-list.md).
- Data model + migration: БД і міграцій немає; `data-model.md` не потрібен для цього зрізу.
- API: HTML `GET /?limit=` і чинний `GET /api/health`; нового JSON API та OpenAPI немає.
- Release note: [changelog](docs/features/session-index/changelog.md); [roadmap](docs/roadmap.md) позначає доставленим лише індекс метаданих.

## Tasks (SDD-Task trailers)

| Task | Commit | Result |
|---|---|---|
| T1 | `f048a69` | сканування метаданих основних сесій |
| T2 | `f9c6721` | ізоляція відмов і діагностика джерела |
| T3 | `a448574` | limit, похідні шляхи та глобальний порядок |
| T4 | `689b641` | повні екрановані поля рядків |
| T5 | `1fa4664` | GET-керування й повідомлення станів |
| T6 | `a55db98` | свіжий обхід у головному HTTP-маршруті |
| T7 | `cdf9acb` | незалежна точність і приватність |
| T1–T8 | `0feeb7d` | технічний checkpoint і коректний суцільний блок trailers |

T1–T7 мають `SDD-Task` у тілі повідомлень; Git не розпізнає їх як фінальні trailers через розділення абзацом. `0feeb7d` додає машинні trailers T1–T8 без переписування історії; цей checkpoint ще не закривав користувацьке приймання T8. Його результати згодом записані в `330412e`, а T8 закрито комітом `9cb49a9`. Fix `81c6e8b` закрив погоджені прогалини тестового плану. Повна простежуваність — [tracker](docs/features/session-index/tasks/tracker.md); фінальний [PASS review](docs/features/session-index/_review/review-2026-11-30.md) — `0b941cc`.

## Verification

- Unit + integration: `rtk npm run verify`, exit 0, **31 pass, 0 fail, 0 skipped**. Один gate охоплює unit, синтетичну файлову систему, реальні відмови прав ОС і HTTP. Початкова спроба в sandbox: exit 1, 25 pass, 4 fail через недоступний loopback; повтор із доступом пройшов.
- Lint + vet: окремих команд немає; `git diff --check` пройшов.
- Ran the feature: реальний `app` із `demoEnvironment()` та фікстурами на вільному loopback-порту. AC-01/02/03/04 — 6/6 сесій, повні метадані незалежно збіглися з диском, глобальний порядок і похідні шляхи правильні. AC-05 — `?limit=2` і повторний запит дали ті самі найновіші 2/6, Rows=2. AC-06 — `01`, `1001` і повторений параметр дали default 50 з поясненням. AC-13 — CSP, loopback, навігація, контроль теми, CSS 200 і health `ok: true` збережені.
- Browser: `test/session-index-browser.check.js` із наявним Playwright і явно заданим Chromium 149.0.7827.55, exit 0, **1 pass, 0 fail, 0 skipped**. Матриця 360/1280 × light/dark × JS on/off — **8/8**, по 1000 рядків, без горизонтального прокручування; довгі поля, клавіатура/фокус, limit/reload/reopen, інертний hostile DOM, refresh після add/edit/delete, 5 сценаріїв відмов і foreign-only source пройшли. `consoleErrors=0`, `externalRequests=0`.
- Load: `rtk proxy node scripts/check-session-index.mjs`, exit 0; 1000 сесій / 10 проєктів, 30 послідовних повних відповідей по 1000 рядків без прогріву; **p95 14.241167 ms ≤ 500 ms**, elapsed 358.963167 ms, 83.574034 відповідей/с, `maximumResponseChecks=true`. Apple M1 Pro, arm64, Darwin 27.2.0, Node v22.23.1. Це локальний вимір.
- Environment recovery: `npm run demo` отримав EPERM у sandbox, потім EADDRINUSE на 4180; перевірка використала вільний порт і закрила свій сервер. Перший browser run не знайшов автоматично обраний executable; повтор використав уже встановлений браузер. Перший тимчасовий HTTP-probe мав хибний селектор theme-control; виправлено лише probe й повторено успішно. Нових залежностей не встановлювали.
- Scope of evidence: gate й review охопили дві наявні локальні зміни розташування assertions у `test/session-index-http.test.js` і `test/skeleton.test.js`; вони семантично переносять перевірки й лишилися поза ship-комітами. Runtime-код від PASS review не змінювався. Інші локальні зміни також не включені.
- KPI: попереднє приймання й його обмеження — [validation.md](docs/features/session-index/validation.md#kpi-scenarios); нового користувацького дослідження не проводили. Технічних відкладень немає. Повний запис ship-перевірки — у [changelog](docs/features/session-index/changelog.md#verification--2026-11-30).

## Operational notes

- Migration: немає. Rollback — повернути попередню версію застосунку; перетворень даних немає.
- Feature flag / config: нового немає. Чинний `CLAUDE_HOME` визначає джерело; demo примусово використовує синтетичні фікстури. Застосунок читає лише метадані, не змінює джерело та слухає `127.0.0.1`.
- Delivery: текст підготовлено для GitHub PR у `main` із `codex/session-index`; push і створення PR ще не виконані.
