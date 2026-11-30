---
status: current
mode: current
updated_at: "2026-11-30"
reflects_commit: "b14adb7"
language: "JavaScript (ESM), Node.js >=22"
build_cmd: ""
test_cmd: "npm run verify"
lint_cmd: ""
migration_tool: ""
frontend: "server-rendered HTML + vanilla CSS + JavaScript"
---

# Architecture map — agent-ops-dashboard

> Поточна архітектура з коду на коміті `b14adb7`; карта для specify / design / data-model / implement.
> Оновлюється через `sdd-survey`. Рішення з ADR і плани з roadmap звірено з реалізацією нижче.
> Повне пересканування: від попереднього зрізу змінилися 6 із 7 модулів. Контекст наступної фічі — Codex поруч із Claude та live-сесії; це ще не реалізовані можливості.

## Stack

- Мова / середовище: JavaScript, ESM (`"type": "module"`); Node.js `>=22`, локальний орієнтир Node 24 у `.nvmrc:1` — `package.json:5`, `package.json:8`.
- HTTP і серверний HTML: Express `^5.2.1` (lockfile: `5.2.1`, `package-lock.json:245`), єдина пряма залежність; документ складають звичайні функції — `package.json:20`, `server.js:22`, `views/layout.js:58`.
- Запуск: `npm run demo` на синтетичних фікстурах; `npm start` читає домашню теку агента, тому для роботи агента використовується demo — `package.json:11`, `package.json:13`, `AGENTS.md:14`.
- Перевірки: `npm run verify` запускає вбудований `node:test`; `preverify` вирівнює mtime фікстур — `package.json:15`, `package.json:16`.
- CI перевіряє Node 22/24/26 на Linux, macOS і Windows; кроки — `npm ci` та `npm run verify` — `.github/workflows/verify.yml:9`, `.github/workflows/verify.yml:18`.
- Окремих build/lint-команд, dev-залежностей і мігратора немає в маніфесті; відповідні машинні ключі порожні — `package.json:10`.

## C4 — system as it is

Контекст: локальний дашборд для одного розробника. Джерело — домашня тека Claude Code;
головна показує індекс із метаданих файлів, без читання вмісту журналів — `server.js:19`,
`server.js:21`, `lib/claude/sessions.js:11`.

```mermaid
C4Context
    title Контекст agent-ops-dashboard
    Person(developer, "Розробник", "Переглядає власний локальний дашборд")
    System(dashboard, "agent-ops-dashboard", "Локальний HTTP-сервер і серверний HTML")
    System_Ext(claudeHome, "Домашня тека Claude Code", "CLAUDE_HOME або ~/.claude, джерело сесій лише для читання")
    Rel(developer, dashboard, "Відкриває у браузері через loopback HTTP")
    Rel(dashboard, claudeHome, "Читає назви, розміри і mtime через синхронний файловий обхід")
```

Контейнери: сервер працює в одному Node.js-процесі. `lib/` і `views/` — модулі цього
процесу, а не окремі сервіси. Браузер отримує готовий HTML і локальні статичні ресурси —
`server.js:11`, `server.js:13`, `server.js:22`, `views/layout.js:58`.

```mermaid
C4Container
    title Поточні контейнери agent-ops-dashboard
    Person(developer, "Розробник", "Працює на власній машині")
    Container(browser, "Браузер", "HTML, CSS, JavaScript", "Показує індекс, надсилає GET-ліміт, перемикає тему")
    Container(server, "Локальний сервер", "Node.js, Express 5", "GET /, GET /api/health і статичні ресурси")
    ContainerDb(preferences, "Налаштування теми", "localStorage", "Вибір теми поточного браузера")
    ContainerDb(claudeFiles, "Домашня тека Claude Code", "Файлова система", "projects з прямими файлами сесій JSONL, лише метадані")
    Rel(developer, browser, "Відкриває дашборд")
    Rel(browser, server, "HTTP через 127.0.0.1, типово порт 4180")
    Rel(browser, preferences, "Читає і записує тему")
    Rel(server, claudeFiles, "readdirSync і lstatSync на кожний GET /")
```

## Module inventory

| Module | Path | Layers | Wired at | Responsibility |
|---|---|---|---|---|
| HTTP-застосунок | `server.js` | маршрути / складання HTML / запуск | `server.js:11` | Статика, `/api/health`, індекс на `/`; сканує Claude на кожний запит, запускається на loopback |
| Реєстр джерел | `lib/sources.js` | реєстр у памʼяті | `server.js:5` | Описи `{id, label, home}`; `listSources()` повертає тільки `{id, label}`, сканера в контракті немає |
| Адаптер Claude | `lib/claude/index.js`, `lib/claude/sessions.js` | шляхи / реєстрація / файловий обхід | `server.js:4` | `claudeHome()`, `projectsDir()`, реекспорт `scanSessions()`; лише прямі регулярні `.jsonl` у проєктах |
| Підготовка індексу | `lib/session-index.js` | чисті функції / модель сторінки | `server.js:6` | Валідація ліміту, глобальне сортування, обрізання, похідний шлях; без файлового доступу |
| HTML-шар | `views/layout.js`, `views/session-index.js` | каркас / примітиви / подання індексу | `server.js:7`, `server.js:8` | Екрановані рядки, GET-форма, стани джерела, попередження; без доступу до диска |
| Статичний UI | `public/` | CSS / браузерна поведінка | `server.js:13` | Єдиний CSS, токени, тема; без збірки та UI-фреймворка |
| Тестовий контур | `test/`, `fixtures/claude-home/` | фікстури / oracle / HTTP-тести / ручні контракти | `package.json:16` | Синтетичні дані, вбудований тестовий рушій |
| Службові скрипти | `scripts/` | standalone `.mjs` | `package.json:10` | Demo, фіксація mtime, verify-hook, перевірка навчальних результатів і навантаження індексу |

## Conventions (cited — the rules a new feature must match)

- **Module wiring / registration:** прямі ESM-імпорти, реєстрація адаптера на імпорті. Нове джерело потребує `registerSource()` і імпорту в `server.js` — `lib/claude/index.js:15`, `server.js:4`, `AGENTS.md:48`. Прямий виклик Claude-сканера є свідомим рішенням для першого джерела — `docs/features/session-index/adr/0002-import-the-claude-scanner-explicitly.md:34`.
- **Module shape:** named exports, `node:` для вбудованих модулів, функції й plain-обʼєкти замість класів; стан реєстру — module-local `Map` — `lib/sources.js:10`, `lib/claude/index.js:2`, `.claude/rules/javascript.md:7`.
- **Error handling:** `throw new Error()` для порушення контракту — `lib/sources.js:14`, `lib/sources.js:22`. Очікувані файлові відмови через `catch` без binding перетворюються на `rootState: available | missing | unavailable`, `skippedProjects`, `skippedFiles`; доступні сесії зберігаються, сирі помилки не потрапляють у view — `lib/claude/sessions.js:12`, `lib/claude/sessions.js:19`, `lib/claude/sessions.js:29`, `views/session-index.js:16`. Це єдиний звіт за feature ADR-0001 — `docs/features/session-index/adr/0001-return-metadata-and-diagnostics-in-one-report.md:34`.
- **IDs:** джерело має `id: 'claude'`, реєстр індексується за `adapter.id` — `lib/claude/index.js:16`, `lib/sources.js:16`. `sessionId` — імʼя файла без `.jsonl`, без UUID-валідації; `projectName` — оригінальна назва теки — `lib/claude/sessions.js:43`. Вони разом беруть участь у tie-break сортуванні, але маршрутів пошуку сесії чи сховища ключів ще немає — `lib/session-index.js:19`, `server.js:19`.
- **Persistence / DB access:** синхронні `lstatSync()` і `readdirSync()` із `withFileTypes`; symlink-кандидати не входять до індексу — `lib/claude/sessions.js:15`, `lib/claude/sessions.js:18`, `lib/claude/sessions.js:23`, `lib/claude/sessions.js:34`. Optional `operations = fs` — seam для детермінованих fault/privacy тестів. JSONL не відкривається — `lib/claude/sessions.js:11`.
- **Migrations:** інструмента й конвенції назв немає — `package.json:10`. Перехід `labels.json` до `sessions.json` описано лише в roadmap — `docs/roadmap.md:26`.
- **Tests:** `node:test` і `node:assert/strict`; helper ставить синтетичний `CLAUDE_HOME` перед dynamic import сервера; `startServer()` відкриває loopback на випадковому порту — `test/skeleton.test.js:1`, `test/helpers.js:6`, `test/helpers.js:11`. Незалежний oracle рахує факти з диска чистим Node; shell-утиліти в тестах заборонені — `test/oracle.js:1`, `.claude/rules/tests.md:11`.
- **Test gate:** `*.test.js` входять у `verify`; `*.check.js` запускаються окремо, зокрема optional browser/load acceptance. Браузерна перевірка використовує вже встановлений Playwright через `PLAYWRIGHT_MODULE`, не додає залежностей — `package.json:16`, `test/session-index-browser.check.js:1`, `test/session-index-browser.check.js:14`, `test/session-index-load.check.js:6`. Mtime фіксуються перед verify/demo — `package.json:12`, `package.json:15`.
- **Inter-module communication:** синхронні виклики в одному процесі: сканер → чиста підготовка сторінки → renderer → `layout()`; черг і окремих внутрішніх сервісів немає — `server.js:21`, `server.js:22`, `server.js:24`.
- **Query / ordering / freshness:** рівно один канонічний цілий `limit` у межах 1–1000, default 50; помилка дає fallback і note. Спершу глобальне сортування за спаданням mtime, потім `projectName` / `sessionId`, і лише тоді slice; похідний шлях не є справжнім cwd — `lib/session-index.js:1`, `lib/session-index.js:9`, `lib/session-index.js:17`, `views/session-index.js:15`. Кожний GET заново сканує диск — `server.js:21`, `test/session-index-http.test.js:52`.
- **HTML safety / CSP:** дані через `esc()`; `title` екранує `layout()`, а готові HTML `body/head/nav` — відповідальність caller. Стилі й скрипти лише локальні, CSP у каркасі — `views/layout.js:3`, `views/layout.js:58`, `views/layout.js:66`, `views/session-index.js:6`, `.claude/rules/views.md:7`.
- **UI / styling:** один глобальний CSS із токенами; HTML-рядок у `layout()`, порожній стан через `empty()`, нативна GET-форма і чотири колонки таблиці — `public/style.css:3`, `views/layout.js:58`, `views/layout.js:96`, `views/session-index.js:13`. Повний інвентар нижче.

## Datastores

| Store | Engine | Accessed via | Notes |
|---|---|---|---|
| Домашня тека Claude Code | Файли JSONL і вкладені артефакти | `claudeHome()` / `projectsDir()`, `lib/claude/index.js:7`; `scanSessions()`, `lib/claude/sessions.js:11` | `CLAUDE_HOME` або `~/.claude`; лише метадані прямих регулярних `.jsonl` у проєктах, без вкладених транскриптів і symlinks |
| Реєстр джерел | `Map` у памʼяті процесу | `registerSource`, `getSource`, `listSources`, `lib/sources.js:10` | Описи `{id, label, home}`; не сховище сесій і не кеш статистики |
| Вибір теми | `localStorage` браузера | `public/theme.js:5`, `public/theme.js:8`, `public/theme.js:28` | Ключ `agent-ops-theme`; недоступність storage обробляється fallback |
| Тестове джерело | Синтетичні `fixtures/claude-home/` і тимчасові дерева | `test/helpers.js:6`, `test/oracle.js:3`, `scripts/demo.mjs:12`, `test/session-index-browser.check.js:17` | Helper/demo підміняють шлях; pin-скрипт змінює лише mtime фікстур — `scripts/pin-fixture-mtimes.mjs:26` |

Звіт сканування й модель сторінки живуть лише в межах запиту; кешу між запитами немає —
`server.js:21`, `lib/session-index.js:17`. Серверного персистентного сховища, БД, ORM чи міграцій
немає. `AGENT_OPS_HOME` і JSON-файл власних назв — прийняте рішення для майбутнього
`lib/store.js`, а не наявний модуль — `docs/adr/0002-dashboard-store-outside-agent-home.md:29`.

## Frontend / UI foundation

- **Component library / design system:** власна бібліотека в коді; канон `docs/design-system.md:9`, інструмент `code`, позиція `responsive-both` — `docs/design-system.md:20`. Реалізація — `views/layout.js` і `public/style.css`, без стороннього UI-kit.
- **Design tokens — colors:** `:root` у `public/style.css:3`. Поверхні `--bg` `#f2f4f6`, `--surface` `#fff`, `--surface-sunken` `#e9edf0`; текст `--text` `#16202a`, `--text-soft` `#46525d`, `--muted` `#6b7782`; акцент `--accent` `#0f6e6b`, `--accent-strong` `#0b5450`, `--accent-tint` `#e1f1ef` — `public/style.css:5`, `public/style.css:12`, `public/style.css:17`. Статуси з тінтами, `--mark-0`…`--mark-5`, `--tok-out`/`--tok-in`/`--tok-cache`, `--model-0`…`--model-3` уже визначені — `public/style.css:22`, `public/style.css:30`, `public/style.css:38`, `public/style.css:43`.
- **Design tokens — spacing / sizing:** `--s1`…`--s7` = 4/8/12/16/24/32/48px; радіуси `--radius` 6px, `--radius-lg` 10px; `--page-max` 1120px — `public/style.css:60`.
- **Design tokens — typography:** `--font-ui` (Avenir Next / Segoe UI Variable / system-ui), `--font-data` (SF Mono / Cascadia / ui-monospace); `--size-xs`…`--size-xl` = 12/13/15/18/24px — `public/style.css:52`. Тіло 15px/1.5, h1 24px/600; ідентифікатори моноширинні, числа з tabular-nums — `public/style.css:136`, `public/style.css:142`, `public/style.css:230`.
- **Theme:** темні значення (`--bg` `#14181d`, `--surface` `#1c2128`, `--text` `#e7ebef`, `--accent` `#3fbfb3`) підставляються через системний media query та явний `data-theme` — `public/style.css:80`, `public/style.css:98`, `public/style.css:113`. `theme.js` завантажується перед CSS, читає вибір до першого кадру; click перемикає тему, dblclick повертає системну — `views/layout.js:69`, `public/theme.js:8`, `public/theme.js:25`, `public/theme.js:31`.
- **Styling approach:** один глобальний vanilla CSS, локальний `<link>`, без препроцесора і збірки — `views/layout.js:70`, `views/AGENTS.md:3`. Поріг 720px: колонки складаються, таблиці показують підписи через `td[data-label]::before`, навігація переноситься — `public/style.css:464`. Є focus ring і переходи до 120ms лише за `prefers-reduced-motion: no-preference` — `public/style.css:141`, `public/style.css:494`.
- **Shared primitives — functions:** `esc()`, `layout()`, `empty()`, `icon()` — `views/layout.js:3`, `views/layout.js:40`, `views/layout.js:58`, `views/layout.js:96`. Shell містить бренд, favicon, SVG-спрайт, `NAV` з `aria-current`, кнопку теми й read-only footer. Нову іконку додавати в `ICONS`, розділ навігації — в `NAV` — `views/layout.js:19`, `views/layout.js:47`.
- **Shared primitives — CSS:** `.toolbar`, `.control`, `.search`, `.segmented`; `.note`, `.empty`, `.table-wrap`, `.num`, `.id`, `.project` — `public/style.css:236`, `public/style.css:246`, `public/style.css:264`, `public/style.css:397`, `public/style.css:414`, `public/style.css:431`. Також підготовлено `.stats`/`.stat`, панелі, `.chart-host`/`.chart-tip`/`.legend`, `.models-bar`, `.spark`, `.rename` — `public/style.css:300`, `public/style.css:325`, `public/style.css:354`, `public/style.css:366`, `public/style.css:379`. Це наявні стилі для повторного використання; відповідних feature-renderer функцій і повних екранів поки немає.
- **Index-specific reuse:** `.session-index` уже доповнює загальну таблицю: fixed layout, перенесення довгих значень, повні ID й похідні шляхи без ellipsis, моношрифт, поле ліміту 6rem; перенесення notes/footer — `public/style.css:439`. Загальні `.id` і `.project-path` обрізають текст, тому для індексу потрібна наявна спеціалізація — `public/style.css:426`, `public/style.css:442`.
- **State / data-fetching:** `limit` живе в URL і нативній GET-формі; theme — в IIFE/localStorage. Клієнтського fetch, автоматичного оновлення та фільтра джерела немає — `server.js:20`, `views/session-index.js:27`, `public/theme.js:4`, `test/session-index-privacy.test.js:105`.
- **Closest UI precedent:** єдиний реалізований екран — індекс `/`: `h1`, `.sub` з кількостями, форма Rows/Apply, семантична таблиця із чотирьох колонок, UTC `<time>`, notes, missing/empty/unavailable стани — `views/session-index.js:3`, `views/session-index.js:13`. Маршрут передає Claude badge і home у shell — `server.js:25`. Зелена крапка `.source` статична й не означає активну сесію — `public/style.css:188`.

## Where things live / closest precedents

1. **Файловий індекс із діагностикою:** `lib/claude/sessions.js:11` → `lib/session-index.js:17` → `views/session-index.js:13`. Сканер повертає `{sessions, rootState, skippedProjects, skippedFiles}`; сесія має `{projectName, sessionId, sizeBytes, mtimeMs}`. Підготовка додає `limit`, `invalidLimit`, `total`, `derivedPath`; поля `source`, active-status, title, cwd чи статистики в цих DTO немає. Прецедент тесту із підмінними файловими операціями — `test/claude-sessions.test.js:23`.
2. **Нове джерело / метадані health:** адаптер `lib/<vendor>/index.js`, `registerSource()` і явний імпорт у composition root. Прецедент — Claude registration та `/api/health` — `lib/claude/index.js:15`, `server.js:15`; HTTP-тест — `test/skeleton.test.js:8`. Реєстрація опису сама не підключає сканер до головної, бо маршрут викликає Claude напряму — `server.js:21`.
3. **SSR-сторінка та URL-стан:** маршрут складає модель, renderer повертає body, `layout()` обгортає його. Повторно використовувати примітиви з §Frontend; приклад — `server.js:19`, `views/session-index.js:13`. HTTP-тест перевіряє ліміти та оновлення після завершених додавань, змін і видалень — `test/session-index-http.test.js:19`, `test/session-index-http.test.js:52`.
4. **Локальна браузерна поведінка під CSP:** окремий файл у `public/`, підключений каркасом. Прецедент — рання тема й listeners — `views/layout.js:69`, `public/theme.js:8`, `public/theme.js:25`. Optional browser acceptance покриває JS on/off, 360/1280px, світлу/темну тему, refresh і hostile DOM — `test/session-index-browser.check.js:13`, `test/session-index-browser.check.js:87`.

Приватність запиту перевіряють незалежний oracle і runtime observer: лише metadata-операції,
без читання вмісту, записів у джерело, зовнішньої мережі та логування —
`test/session-index-privacy.test.js:60`, `test/runtime-guard.js:29`. Optional load script створює
1000 синтетичних сесій у 10 проєктах, робить 30 запитів, перевіряє максимальну відповідь і
p95 <500ms — `scripts/check-session-index.mjs:14`, `scripts/check-session-index.mjs:65`.
Це наявні перевірки, а не результати нового browser/load запуску в цьому survey.
Навчальні `lessons/` й архівні `examples/` не є основою нових артефактів — `AGENTS.md:57`.

## Constraints & known tech-debt

- Домашня тека агента лише читається; виняток запису — mtime синтетичних фікстур. Переліки будуються з метаданих; JSONL читається лише за прямою вимогою специфікації — `AGENTS.md:37`, `AGENTS.md:38`, `scripts/pin-fixture-mtimes.mjs:26`.
- Текст розмов, справжні транскрипти, ключі й особисті дані не потрапляють у UI, репозиторій, логи чи за межі машини. ADR-0001 задає закритий перелік полів для майбутніх readers; розширення потребує рішення людини та зміни меж разом зі специфікацією — `AGENTS.md:39`, `AGENTS.md:43`, `docs/adr/0001-read-only-agent-home-closed-field-list.md:29`. Поточний індекс суворіший: узагалі не відкриває JSONL — `lib/claude/sessions.js:11`.
- Нові залежності, UI-фреймворк і frontend build потребують окремого рішення; залежність одна — Express. CSP та bind `127.0.0.1` не послаблювати — `AGENTS.md:41`, `AGENTS.md:42`, `views/layout.js:66`, `server.js:32`.
- Тести й запуск агента — лише синтетичні fixtures; використовувати demo, не `npm start`. Oracle — чистий Node для Windows; перед тестами поза npm lifecycle виконати pin-скрипт — `AGENTS.md:14`, `AGENTS.md:19`, `AGENTS.md:40`, `test/helpers.js:6`.
- Весь файловий доступ синхронний. Індекс обходить метадані на кожний запит і сортує всі доступні записи до обрізання; це не атомарний snapshot паралельно змінюваного джерела — `lib/claude/sessions.js:11`, `lib/session-index.js:19`, `docs/features/session-index/adr/0001-return-metadata-and-diagnostics-in-one-report.md:50`. Час першого читання вмісту сотень журналів лишається майбутнім питанням D6, наявний індекс його не перевіряє — `docs/roadmap.md:48`.
- Код і коментарі англійською, документи в `docs/` і `CONTEXT.md` українською — `AGENTS.md:33`. Локальне `artifact_language: en` не змінено; карта виконує явну мовну вимогу репозиторію.
- **Межа майбутньої підтримки Codex:** немає `lib/codex/`, `lib/sessions.js`, `fixtures/codex-home/` і runtime-підтримки `CODEX_HOME`. Головна, health, тексти помилок і fixture harness привʼязані до Claude — `server.js:4`, `server.js:16`, `server.js:25`, `views/session-index.js:16`, `test/helpers.js:6`, `scripts/demo.mjs:12`, `scripts/pin-fixture-mtimes.mjs:10`. Розширений контракт адаптера, бейджі рядків, `?source=` та політика колізій ID є тільки планом `codex-source` — `docs/roadmap.md:27`. Формат Codex і твердження про UUID з roadmap цим survey не перевірялися; реальні agent homes не досліджувалися.
- **Межа live:** наявна гарантія — новий стан після наступного GET/reload. Полів активності, автоматичного polling, filesystem watch, SSE чи WebSocket у runtime немає — `server.js:19`, `views/layout.js:69`, `test/session-index-http.test.js:52`. Значення «live» (активні сесії, автооновлення чи обидва), критерії активності й затримку оновлення має визначити специфікація наступної фічі; mtime та статична зелена крапка такої гарантії не дають — `lib/claude/sessions.js:44`, `public/style.css:188`.
- Документаційний борг: коментар реєстру й карта `views/AGENTS.md` відстають від коду; dark-only допоміжні токени й ширина sparkline розходяться з каноном. Деталі нижче; survey не змінює реалізацію чи авторські рішення.

## Reconciliation with the authored architecture doc

Окремих `docs/architecture.md` і `ARCHITECTURE.md` немає. `CLAUDE.md:1` посилається на
`AGENTS.md`; авторитетні входи — ці інструкції, `CONTEXT.md`, дизайн-канон, сім загальних ADR
та два ADR `session-index`. Їх не перезаписано. Карта описує реалізацію, roadmap — майбутні кроки.

| Authored decision | Current implementation / reconciliation |
|---|---|
| ADR-0001: read-only і закритий список полів | Метадані читаються, вміст журналів — ні. Майбутні readers мусять дотримуватися закритого списку — `lib/claude/sessions.js:11`, `docs/adr/0001-read-only-agent-home-closed-field-list.md:29` |
| ADR-0002: JSON-сховище поза agent home | Прийняте майбутнє рішення; `lib/store.js` і runtime `AGENT_OPS_HOME` ще немає — `docs/adr/0002-dashboard-store-outside-agent-home.md:29`, `server.js:4` |
| ADR-0003: SSR, CSP, URL-стан | Реалізовано, включно з GET-формою ліміту; інших фільтрів ще немає — `views/layout.js:66`, `views/session-index.js:27`, `docs/adr/0003-server-rendered-html-csp-state-in-url.md:27` |
| ADR-0004: спільні semantic tokens і системна тема | Тема реалізована, але допоміжні dark-only `--dark-*` суперечать забороні окремих темних імен — `public/theme.js:8`, `public/style.css:78`, `docs/adr/0004-theme-same-tokens-system-first.md:31` |
| ADR-0005: кольори проєктів за рангом | Палітра є, алгоритму ранжування й `assignColors` немає; індекс не фарбує проєкти — `public/style.css:29`, `views/session-index.js:7`, `docs/adr/0005-project-colors-by-rank.md:26` |
| ADR-0006: in-memory memo за path/size/mtime | Майбутня стратегія; статистики, memo й eviction немає, метадані скануються заново — `docs/adr/0006-in-memory-memo-no-persisted-cache.md:27`, `server.js:21` |
| ADR-0007: статична датована таблиця цін | `lib/pricing.js`, вартість і `asOf` ще не реалізовані — `docs/adr/0007-pricing-static-dated-table-estimate.md:28`, `docs/roadmap.md:25` |
| Feature ADR-0001: один звіт метаданих і діагностики | Реалізовано report, rootState і skip counters — `docs/features/session-index/adr/0001-return-metadata-and-diagnostics-in-one-report.md:34`, `lib/claude/sessions.js:12` |
| Feature ADR-0002: явний імпорт Claude-сканера | Реалізовано; пряме знання Claude у маршруті є чинним рішенням. Коментар `lib/sources.js` про registry-only та `listSessions/readSession` застарілий — `docs/features/session-index/adr/0002-import-the-claude-scanner-explicitly.md:34`, `server.js:4`, `lib/sources.js:3` |
| Карта HTML-шару | `views/AGENTS.md:7` називає `layout.js` усім шаром, а `views/AGENTS.md:20` — server єдиним споживачем; тепер є renderer, який імпортує примітиви — `views/session-index.js:1` |
| Дизайн-канон | Примітиви повторно використано. Описи графіків/рангових міток є планом; поточний індекс має нативний input, а не segmented links. Канон sparkline 120×22, CSS ширина 160px — `docs/design-system.md:60`, `public/style.css:366`, `views/session-index.js:27` |
| Roadmap / доменні терміни | `session-index` shipped лише як S-зріз метаданих; решта дашборду й `codex-source` лишаються планом — `docs/roadmap.md:23`, `docs/roadmap.md:27`, `docs/roadmap.md:29`. Словник проєктних тек і прямих JSONL нині відповідає Claude; для Codex його треба буде звірити зі специфікацією — `CONTEXT.md:11` |

Історичний контекст spec про каркас без сканера не описує поточний runtime —
`docs/features/session-index/spec.md:16`. Поточні факти взято з коду й тестів.
Автоматичні браузерні acceptance-перевірки вже існують як optional `.check.js`, але не входять
у `verify` — `test/session-index-browser.check.js:1`, `package.json:16`.
