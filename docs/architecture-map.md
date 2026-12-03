---
status: current
mode: current
updated_at: "2026-12-02"
reflects_commit: "36618d2"
language: "JavaScript (ESM), Node.js >=22"
build_cmd: ""
test_cmd: "npm run verify"
lint_cmd: ""
migration_tool: ""
frontend: "server-rendered HTML + vanilla CSS + JavaScript"
---

# Architecture map — agent-ops-dashboard

Карта описує runtime після реалізації `codex-source`. Native hidden-сценарій T14
підтверджено в Safari; [докази й обмеження](features/codex-source/validation.md).
Стан реалізації відокремлено від статусу випуску в [roadmap](roadmap.md).

## Stack

JavaScript ESM, Node.js >=22; орієнтир `.nvmrc` — Node 24. Express 5 — єдина пряма
залежність, dev-залежностей немає. HTML складають функції, окремої frontend-збірки,
БД, ORM, мігратора й лінтера немає — `package.json`, `server.js:1`, `views/layout.js:58`.

`npm run verify` запускає `node:test` для `test/*.test.js`; preverify вирівнює mtime
фікстур. Browser `.check.js` і load-скрипт запускаються окремо. CI перевіряє Node
22/24/26 на Linux/macOS/Windows — `package.json`, `.github/workflows/verify.yml`.

## C4 — system as it is

```mermaid
C4Context
    title Контекст agent-ops-dashboard
    Person(developer, "Розробник", "Переглядає локальні записані сесії")
    System(dashboard, "agent-ops-dashboard", "Loopback HTTP, SSR і локальний браузерний скрипт")
    System_Ext(claude, "CLAUDE_HOME", "Claude Code: лише файлові метадані")
    System_Ext(codex, "CODEX_HOME", "Codex CLI та застосунок: метадані й обмежений початковий запис")
    Rel(developer, dashboard, "Переглядає індекс і свіжість перевірки")
    Rel(dashboard, claude, "Лише читає")
    Rel(dashboard, codex, "Лише читає")
```

```mermaid
C4Container
    title Контейнери
    Person(developer, "Розробник", "Локальна машина")
    Container(browser, "Браузер", "HTML/CSS/JavaScript", "GET-форма, фрагменти, перевірка версії й видимості")
    Container(server, "Сервер", "Node.js/Express", "Синхронний обхід, RAM-знімки, HTML")
    ContainerDb(files, "Домашні теки агентів", "Файлова система", "Два незалежні read-only джерела")
    ContainerDb(theme, "Тема", "localStorage", "Лише налаштування вигляду")
    Rel(developer, browser, "Відкриває індекс")
    Rel(browser, server, "HTTP через 127.0.0.1; сторінка та фрагмент")
    Rel(server, files, "Синхронно читає погоджені дані")
    Rel(browser, theme, "Зберігає тему")
```

## Module inventory

| Module | Path | Responsibility |
|---|---|---|
| HTTP composition | `server.js:22` | `/` і `/fragments/session-index`, no-store, query-валідація, 200/400, каркас лише для сторінки |
| Registry | `lib/sources.js:12` | Перевіряє синхронний `scanSessions`; `listSources()` віддає тільки `{id,label}` |
| Claude adapter | `lib/claude/index.js`, `lib/claude/sessions.js` | Прямі регулярні JSONL у проєктах; вміст не відкривається; спільний report |
| Codex adapter | `lib/codex/index.js`, `lib/codex/sessions.js:26` | `sessions/YYYY/MM/DD`, CLI/app імена, виключення, найновіший перевірений представник ID |
| Bounded reader | `lib/codex/session-meta.js:65` | Перевірки типу/предків/realpath/fd; до першого LF включно, максимум 1 MiB; замкнена проєкція |
| Snapshot coordinator | `lib/session-state.js:10` | Окремий RAM-знімок за source/home; partial upsert, stale, full replace, runId/revision |
| Index projection | `lib/session-index.js:17` | Вибір, глобальний mtime/source/ID порядок, загальний ліміт, recentlyModified, чесні кількості |
| HTML views | `views/session-index.js:22`, `views/session-index.js:57` | Спільний section результату, сім колонок, форма поза section, UTC й екранування |
| Browser refresh | `public/session-index.js:44`, `public/session-index.js:77` | Guards, один запит, 2 с після завершення, visibility, URL-навігація, transport warning |
| Shell/theme/style | `views/layout.js`, `public/theme.js`, `public/style.css` | CSP, SSR-каркас, системна/явна тема, responsive таблиця, спільні токени |
| Synthetic harness | `test/helpers.js`, `scripts/demo.mjs`, `fixtures/` | Обидва home задаються до імпорту застосунку; demo на 4180 |
| Acceptance tools | `test/runtime-guard.js`, `test/oracle.js`, `test/session-index-browser.check.js`, `test/session-index-native-browser.check.js`, `scripts/check-session-index.mjs` | Незалежні факти з диска, спостереження доступу, реальний Chrome, native Safari hidden/return, 30 повних load-відповідей |

## Conventions

ESM/named exports; вбудовані імпорти з `node:`; функції/plain-об'єкти без класів;
синхронний `node:fs`. Очікувані файлові помилки перетворюються на безпечні стани й
лічильники без тексту помилки — `.claude/rules/javascript.md`, `lib/codex/sessions.js`.

Адаптер реєструється при імпорті й має бути явно імпортований `server.js`. Джерела
повертають `{sessions,rootState,complete,skippedFiles,skippedDirectories}`. Спільний
рядок містить лише sourceId/sessionId/projectPath/projectPathKind/sizeBytes/mtimeMs.
Координатор додає verifiedAtMs/stale; проєкція — recentlyModified. Codex UUID
канонізується до нижнього регістру; Claude ID походить від імені файла без UUID-валідації.

Для Codex дозволені лише `type`, `payload.id`, `payload.cwd` і ключ різновиду
`payload.source`. Жодного обходу cwd, історії чи fallback на ID імені файла.
Однобайтові дескрипторні читання з явними позиціями зупиняються точно на LF.
Це свідомий компроміс продуктивності для межі приватності — `lib/codex/session-meta.js`.

## Datastores

Домашні теки Claude/Codex — лише джерела. RAM-знімок зберігає останні перевірені
рядки всіх сесій до ліміту між запитами; зміна home скидає дані, включно з A–B–A.
За partial непідтверджені рядки лишаються stale до повної перевірки. Після restart
процесу RAM-знімків немає, runId новий. Дискового кешу чи записів у джерела немає.
localStorage використовується лише для теми. `AGENT_OPS_HOME` і майбутнє власне
сховище назв залишаються ADR, runtime їх не реалізує.

## Frontend / UI foundation

Канон — [design-system.md](design-system.md), власні code-компоненти, responsive-both.
Єдиний CSS містить токени `--bg`, `--surface`, `--text`, `--accent`, `--warn`,
`--s1`…`--s7`, `--font-ui`, `--font-data`; ті самі назви для світлої/темної теми.
Тема завантажується до CSS; індекс — окремий локальний ES module під чинною CSP.

Повторно використовуються layout/esc/empty/icon, `.toolbar`, `.note`, `.empty`,
`.table-wrap`, `.num`, `.id`, `.project-path`, focus ring. На 720px таблиця стає
списком підписаних клітинок. `.session-index` переносить довгі ID/шляхи без ellipsis.
Форма лишається поза replace-блоком. Відповідь парситься в інертному template,
перевіряється за закритим набором тегів/атрибутів і переноситься як вузол.

`source`/`limit` живуть у URL. Валідація фрагмента звіряє selection/limit/generation,
runId/revision; попередній runId після restart більше не приймається. Непридатна
поточна відповідь зберігає дані/час і показує transport warning; stale джерела —
окремий серверний стан. Без JS працюють GET-форма й Refresh.

## Constraints & known tech-debt

- Слухати лише `127.0.0.1`; не послаблювати CSP, не додавати залежностей або build.
- Claude лишається metadata-only; Codex читає лише погоджений перший рядок. Нові поля потребують рішення людини й зміни специфікації/AGENTS.md.
- Symlink/reparse або неперевірена ідентичність відкритого файла дають відмову. Реальні OS-перевірки виконано локально на macOS; CI інших ОС у цьому запуску не виконано.
- Усі обходи синхронні, кожен допустимий GET перевіряє обидва джерела. Затримка одного може затримати відповідь загалом; знімок не є атомарним станом файлової системи.
- Recently modified — давність журналу, без тверджень про активність/очікування/завершення агента. SSE/WebSocket/filesystem watch немає.
- T14 native hidden/return перевірено у двох 10-секундних сценаріях Safari WebDriver;
  окремий сценарій не входить до `npm run verify` і потребує ввімкненої Safari remote automation.
- Стара карта `views/AGENTS.md` відстає від окремого renderer. Допоміжні dark-only токени та sparkline 160px проти канону 120×22 — попередній дизайн-борг, цією фічею не змінений.
- Навчальні `lessons/` й архівні `examples/` призначені людині; вони не є джерелом реалізації.

## Reconciliation with authored decisions

Загальні ADR read-only/CSP/SSR/тем зберігаються. Registry report, RAM-знімки,
HTML-фрагменти, version guards і bounded Codex reader відповідають шести
[ADR codex-source](features/codex-source/adr/). Прямий Claude-виклик зі старого
session-index замінено композицією через реєстр. Майбутні статистика, memo за
path/size/mtime, рангові кольори, ціни та власні назви ще не реалізовані.
Карта описує поточний код; незалежне review й ship цією реалізацією не замінюються.
