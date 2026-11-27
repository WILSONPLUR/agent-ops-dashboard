---
status: current
mode: current
updated_at: "2026-11-27"
reflects_commit: "1712a73"
language: "JavaScript (ESM), Node.js >=22"
build_cmd: ""
test_cmd: "npm run verify"
lint_cmd: ""
migration_tool: ""
frontend: "server-rendered HTML + vanilla CSS + JavaScript"
---

# Architecture map — agent-ops-dashboard

> Поточна архітектура з коду на коміті `1712a73`; карта для specify / design / data-model / implement.
> Оновлюється через `sdd-survey`. Рішення з ADR і плани з roadmap звірено з реалізацією нижче.

## Stack

- Мова / середовище: JavaScript, ESM (`"type": "module"`); Node.js `>=22`, локальний орієнтир Node 24 у `.nvmrc:1` — `package.json:5`, `package.json:8`.
- HTTP і серверний HTML: Express `^5.2.1` (lockfile: `5.2.1`, `package-lock.json:245`), єдина пряма залежність; документ складають звичайні функції — `package.json:20`, `server.js:18`, `views/layout.js:58`.
- Запуск: `npm run demo` на синтетичних фікстурах; `npm start` читає домашню теку агента, тому для роботи агента використовується demo — `package.json:11`, `package.json:13`, `AGENTS.md:14`.
- Перевірки: `npm run verify` запускає вбудований `node:test`; `preverify` вирівнює mtime фікстур — `package.json:15`, `package.json:16`.
- CI перевіряє Node 22/24/26 на Linux, macOS і Windows; кроки — `npm ci` та `npm run verify` — `.github/workflows/verify.yml:9`, `.github/workflows/verify.yml:18`.
- Окремих build/lint-команд, dev-залежностей і мігратора немає в маніфесті; відповідні машинні ключі порожні — `package.json:10`.

## C4 — system as it is

Контекст: локальний дашборд для одного розробника. Джерело — домашня тека Claude Code;
поточний каркас лише визначає і показує її шлях, журналів ще не читає — `server.js:13`,
`server.js:18`, `lib/claude/index.js:6`.

```mermaid
C4Context
    title Контекст agent-ops-dashboard
    Person(developer, "Розробник", "Переглядає власний локальний дашборд")
    System(dashboard, "agent-ops-dashboard", "Локальний HTTP-сервер і серверний HTML")
    System_Ext(claudeHome, "Домашня тека Claude Code", "CLAUDE_HOME або ~/.claude, джерело сесій лише для читання")
    Rel(developer, dashboard, "Відкриває у браузері через loopback HTTP")
    Rel(dashboard, claudeHome, "Визначає шлях, читання журналів ще не реалізовано")
```

Контейнери: сервер працює в одному Node.js-процесі. `lib/` і `views/` — модулі цього
процесу, а не окремі сервіси. Браузер отримує готовий HTML і локальні статичні ресурси —
`server.js:9`, `server.js:11`, `server.js:18`, `views/layout.js:58`.

```mermaid
C4Container
    title Поточні контейнери agent-ops-dashboard
    Person(developer, "Розробник", "Працює на власній машині")
    Container(browser, "Браузер", "HTML, CSS, JavaScript", "Показує HTML, перемикає тему")
    Container(server, "Локальний сервер", "Node.js, Express 5", "GET /, GET /api/health і статичні ресурси")
    ContainerDb(preferences, "Налаштування теми", "localStorage", "Вибір теми поточного браузера")
    Rel(developer, browser, "Відкриває дашборд")
    Rel(browser, server, "HTTP через 127.0.0.1, типово порт 4180")
    Rel(browser, preferences, "Читає і записує тему")
```

## Module inventory

| Module | Path | Layers | Wired at | Responsibility |
|---|---|---|---|---|
| HTTP-застосунок | `server.js` | маршрути / складання HTML / запуск | `server.js:9` | Статика, `/api/health`, головна сторінка-заглушка; прямий запуск на loopback |
| Реєстр джерел | `lib/sources.js` | реєстр у памʼяті | `server.js:5` | Зберігає описи джерел `{id, label, home}`; читання сесій не реалізує |
| Адаптер Claude | `lib/claude/index.js` | доступ до шляхів / реєстрація | `server.js:4` | Обчислює `claudeHome()` і `projectsDir()`, реєструється при імпорті |
| HTML-каркас | `views/layout.js` | подання / HTML-примітиви | `server.js:6` | `layout()`, `esc()`, `empty()`, `icon()`; без доступу до диска |
| Статичний UI | `public/` | CSS / браузерна поведінка | `server.js:11` | Єдиний CSS, токени, тема; без збірки та UI-фреймворка |
| Тестовий контур | `test/`, `fixtures/claude-home/` | фікстури / oracle / HTTP-тести / ручні контракти | `package.json:16` | Синтетичні дані, вбудований тестовий рушій |
| Службові скрипти | `scripts/` | standalone `.mjs` | `package.json:10` | Demo, фіксація mtime, verify-hook, перевірка навчальних результатів |

## Conventions (cited — the rules a new feature must match)

- **Module wiring / registration:** прямі ESM-імпорти; адаптер реєструється як побічний ефект імпорту. Нове джерело потребує `registerSource()` і імпорту в `server.js` — `lib/claude/index.js:14`, `server.js:4`, `AGENTS.md:48`.
- **Module shape:** named exports, імпорти вбудованих модулів із `node:`, функції та plain-обʼєкти замість класів; поточний стан реєстру — module-local `Map` — `lib/sources.js:10`, `lib/claude/index.js:2`, `.claude/rules/javascript.md:7`.
- **Error handling:** звичайний `throw new Error()` для порушення контракту — `lib/sources.js:14`, `lib/sources.js:22`. Для недоступних даних — `catch` без binding і fallback/skip; наявні приклади в test oracle й темі — `test/oracle.js:13`, `public/theme.js:8`. Скрипт demo окремо обробляє помилку запуску зі змінною — `scripts/demo.mjs:18`; централізованого HTTP error handler ще немає — `server.js:11`.
- **IDs:** джерело має явний рядковий `id: 'claude'`; реєстр індексується за `adapter.id` — `lib/claude/index.js:15`, `lib/sources.js:16`. Доменна сесія — один `<sessionId>.jsonl` безпосередньо в теці проєкту; генератора чи валідатора session ID в runtime ще немає — `CONTEXT.md:13`, `lib/claude/index.js:6`.
- **Persistence / DB access:** файлові операції синхронні, джерело сесій лише для читання. Приклад обходу з `lstatSync()` є в тестовому oracle, це не runtime-сканер — `.claude/rules/javascript.md:10`, `test/oracle.js:3`, `test/oracle.js:8`. Адаптер поки лише будує шляхи — `lib/claude/index.js:6`.
- **Migrations:** інструмента й конвенції назв немає; не вигадувати їх для поточного каркаса — `package.json:10`. Майбутній перехід `labels.json` до `sessions.json` описано лише в roadmap — `docs/roadmap.md:26`.
- **Tests:** вбудовані `node:test` і `node:assert/strict`; спочатку helper із синтетичним `CLAUDE_HOME`, потім dynamic import сервера; `startServer()` відкриває loopback на випадковому порту — `test/skeleton.test.js:1`, `test/helpers.js:6`, `test/helpers.js:11`. Факти з диска рахує чистий Node oracle; shell-утиліти в тестах заборонені — `test/oracle.js:1`, `.claude/rules/tests.md:11`.
- **Test gate:** `*.test.js` входять у `verify`, `*.check.js` — ручні контракти навчальних артефактів; mtime фіксуються перед verify/demo — `package.json:12`, `package.json:15`, `package.json:16`, `.claude/rules/tests.md:8`.
- **Inter-module communication:** виклики функцій у тому самому процесі; черг, подій чи окремих внутрішніх HTTP-сервісів немає — `server.js:4`, `server.js:14`, `server.js:18`.
- **HTML safety / CSP:** значення з даних через `esc()`; `title` екранує `layout()`, а `body`, `head`, `nav` уже є готовим HTML, за них відповідає caller. CSP — у каркасі, скрипти й стилі — окремі локальні файли — `views/layout.js:3`, `views/layout.js:58`, `views/layout.js:66`, `.claude/rules/views.md:7`.
- **UI / styling:** один глобальний CSS із токенами й наявними класами; сторінка — HTML-рядок у `layout()`, порожній стан через `empty()` — `views/layout.js:58`, `views/layout.js:96`, `public/style.css:3`. Інвентар для повторного використання нижче.

## Datastores

| Store | Engine | Accessed via | Notes |
|---|---|---|---|
| Домашня тека Claude Code | Файли JSONL і вкладені артефакти | Наразі лише `claudeHome()` / `projectsDir()`, `lib/claude/index.js:6` | `CLAUDE_HOME` або `~/.claude`; runtime ще не сканує і не парсить журнали. Сесія — файл верхнього рівня проєкту (`CONTEXT.md:13`) |
| Реєстр джерел | `Map` у памʼяті процесу | `registerSource`, `getSource`, `listSources`, `lib/sources.js:10` | Описи `{id, label, home}`; не сховище сесій і не кеш їхньої статистики |
| Вибір теми | `localStorage` браузера | `public/theme.js:5`, `public/theme.js:8`, `public/theme.js:28` | Ключ `agent-ops-theme`; недоступність storage обробляється fallback |
| Тестове джерело | Синтетичні `fixtures/claude-home/` | `test/helpers.js:6`, `test/oracle.js:3`, `scripts/demo.mjs:12` | Helper і demo підміняють шлях; pin-скрипт змінює лише mtime фікстур (`scripts/pin-fixture-mtimes.mjs:26`) |

Серверного персистентного сховища, БД, ORM чи міграцій поки немає. `AGENT_OPS_HOME`
і JSON-файл власних назв — прийняте рішення для майбутнього `lib/store.js`,
а не наявний модуль — `docs/adr/0002-dashboard-store-outside-agent-home.md:29`.

## Frontend / UI foundation

- **Component library / design system:** власна бібліотека в коді; канон `docs/design-system.md:9`, інструмент `code`, позиція `responsive-both` — `docs/design-system.md:20`. Реалізація — `views/layout.js` і `public/style.css`, без стороннього UI-kit.
- **Design tokens — colors:** `:root` у `public/style.css:3`. Поверхні `--bg` `#f2f4f6`, `--surface` `#fff`, `--surface-sunken` `#e9edf0`; текст `--text` `#16202a`, `--text-soft` `#46525d`, `--muted` `#6b7782`; акцент `--accent` `#0f6e6b`, `--accent-strong` `#0b5450`, `--accent-tint` `#e1f1ef` — `public/style.css:5`, `public/style.css:12`, `public/style.css:17`. Статуси з тінтами, `--mark-0`…`--mark-5`, `--tok-out`/`--tok-in`/`--tok-cache`, `--model-0`…`--model-3` уже визначені — `public/style.css:22`, `public/style.css:30`, `public/style.css:38`, `public/style.css:43`.
- **Design tokens — spacing / sizing:** `--s1`…`--s7` = 4/8/12/16/24/32/48px; радіуси `--radius` 6px, `--radius-lg` 10px; `--page-max` 1120px — `public/style.css:60`.
- **Design tokens — typography:** `--font-ui` (Avenir Next / Segoe UI Variable / system-ui), `--font-data` (SF Mono / Cascadia / ui-monospace); `--size-xs`…`--size-xl` = 12/13/15/18/24px — `public/style.css:52`. Тіло 15px/1.5, h1 24px/600; ідентифікатори моноширинні, числа з tabular-nums — `public/style.css:136`, `public/style.css:142`, `public/style.css:230`.
- **Theme:** темні значення (`--bg` `#14181d`, `--surface` `#1c2128`, `--text` `#e7ebef`, `--accent` `#3fbfb3`) підставляються через системний media query та явний `data-theme` — `public/style.css:80`, `public/style.css:98`, `public/style.css:113`. `theme.js` завантажується перед CSS, читає вибір до першого кадру; click перемикає тему, dblclick повертає системну — `views/layout.js:69`, `public/theme.js:8`, `public/theme.js:25`, `public/theme.js:31`.
- **Styling approach:** один глобальний vanilla CSS, локальний `<link>`, без препроцесора і збірки — `views/layout.js:70`, `views/AGENTS.md:3`. Поріг 720px: колонки складаються, таблиці показують підписи через `td[data-label]::before`, навігація переноситься — `public/style.css:448`. Є focus ring і переходи до 120ms лише за `prefers-reduced-motion: no-preference` — `public/style.css:141`, `public/style.css:478`.
- **Shared primitives — functions:** `esc()`, `layout()`, `empty()`, `icon()` — `views/layout.js:3`, `views/layout.js:40`, `views/layout.js:58`, `views/layout.js:96`. Shell містить бренд, favicon, SVG-спрайт, `NAV` з `aria-current`, кнопку теми й read-only footer. Нову іконку додавати в `ICONS`, розділ навігації — в `NAV` — `views/layout.js:19`, `views/layout.js:47`.
- **Shared primitives — CSS:** `.toolbar`, `.control`, `.search`, `.segmented`; `.note`, `.empty`, `.table-wrap`, `.num`, `.id`, `.project` — `public/style.css:236`, `public/style.css:246`, `public/style.css:264`, `public/style.css:397`, `public/style.css:414`, `public/style.css:431`. Також підготовлено `.stats`/`.stat`, панелі, `.chart-host`/`.chart-tip`/`.legend`, `.models-bar`, `.spark`, `.rename` — `public/style.css:300`, `public/style.css:325`, `public/style.css:354`, `public/style.css:366`, `public/style.css:379`. Це наявні стилі для повторного використання; відповідних feature-renderer функцій і повних екранів поки немає.
- **State / data-fetching:** поточний браузерний стан — лише тема в IIFE, DOM listeners і localStorage; клієнтського fetch немає — `public/theme.js:4`. Фільтри через query string і GET-форми — прийнята майбутня конвенція, не наявний код фільтрації — `docs/adr/0003-server-rendered-html-csp-state-in-url.md:31`, `server.js:17`.
- **Closest UI precedent:** головна сторінка-заглушка складає `h1`, `.sub` і `empty()` у `layout()` — `server.js:17`. Це єдиний реалізований екран. Параметри `source` та `home` каркаса поки не передані маршрутом, тому бейдж джерела й шлях у футері не показані — `server.js:18`, `views/layout.js:59`.

## Where things live / closest precedents

1. **Нове джерело / метадані health:** адаптер у `lib/<vendor>/index.js`, реєстрація через `registerSource()` і явний імпорт у composition root. Прецедент — Claude registration і `GET /api/health` — `lib/claude/index.js:14`, `server.js:4`, `server.js:13`; HTTP-тест — `test/skeleton.test.js:8`. Поточний контракт `{id, label, home}` не розширювати мовчки до запланованого контракту читання сесій.
2. **Нова SSR-сторінка:** маршрут складає body, обгортає його в `layout()` і віддає HTML. Повторно використовувати токени й примітиви з §Frontend; порожній стан — `empty()` — `server.js:17`, `views/layout.js:58`, `views/layout.js:96`; smoke-тест shell/CSP — `test/skeleton.test.js:15`.
3. **Локальна браузерна поведінка під CSP:** окремий файл у `public/`, підключений каркасом. Прецедент — раннє застосування теми та listeners; статичну видачу і порядок завантаження перевіряє HTTP-тест — `public/theme.js:8`, `public/theme.js:25`, `views/layout.js:69`, `test/skeleton.test.js:21`. Цей тест не перевіряє кліки в реальному браузері.

Runtime-обходу сесій, читання статистики, persistence чи аналітичних сторінок для копіювання ще
немає. `test/oracle.js:3` — тестовий еталон фактів із диска, не готовий application service.
Навчальні `lessons/` та архівні `examples/` не є основою нових артефактів без прямого прохання —
`AGENTS.md:57`, `AGENTS.md:58`.

## Constraints & known tech-debt

- Домашня тека агента лише читається; виняток запису стосується лише mtime синтетичних фікстур. Переліки будувати з метаданих; JSONL читати тільки за прямою вимогою специфікації — `AGENTS.md:37`, `AGENTS.md:38`, `scripts/pin-fixture-mtimes.mjs:26`.
- Текст розмов, справжні транскрипти, ключі й особисті дані не потрапляють у UI, репозиторій, логи чи за межі машини. ADR-0001 задає закритий перелік полів для майбутніх readers; розширення потребує рішення людини й зміни меж разом зі специфікацією — `AGENTS.md:39`, `AGENTS.md:43`, `docs/adr/0001-read-only-agent-home-closed-field-list.md:31`.
- Нові залежності, UI-фреймворк і frontend build потребують окремого рішення; чинна залежність одна — Express. CSP та bind `127.0.0.1` не послаблювати — `AGENTS.md:41`, `AGENTS.md:42`, `.claude/rules/views.md:10`, `views/layout.js:66`, `server.js:28`.
- Тести й запуск агента — лише синтетичні fixtures; використовувати demo, не `npm start`. Факти з диска рахувати Node-кодом, щоб підтримувати Windows. Перед тестами поза npm lifecycle спочатку виконати pin-скрипт — `AGENTS.md:14`, `AGENTS.md:19`, `AGENTS.md:40`, `.claude/rules/tests.md:11`, `test/helpers.js:6`.
- Весь файловий доступ синхронний. Холодне читання сотень журналів — ще відкрите питання D6; майбутня мемоізація не усуває цю затримку. Вимірів у цій карті немає — `.claude/rules/javascript.md:10`, `docs/roadmap.md:48`.
- Код і коментарі англійською, документи в `docs/` і `CONTEXT.md` українською — `AGENTS.md:33`. Локальне `artifact_language: en` не змінено; ця карта виконує явну мовну вимогу репозиторію.
- Технічний борг у документації: коментарі про контракт адаптера й автоматичне підключення не відповідають коду; розміри sparkline та правила dark-токенів розходяться з каноном. Деталі нижче; survey фіксує розбіжності, не змінює реалізацію.

## Reconciliation with the authored architecture doc

Окремих `docs/architecture.md` і `ARCHITECTURE.md` немає. `CLAUDE.md:1` посилається на
`AGENTS.md`; авторитетними входами були ці інструкції, `CONTEXT.md`, дизайн-канон і сім ADR.
Жоден із цих документів не перезаписано. Карта описує поточний каркас, а roadmap — подальшу роботу.

| Authored decision | Current implementation / reconciliation |
|---|---|
| ADR-0001: read-only джерело і закритий список полів | Джерело не змінюється, але runtime-reader ще не існує; адаптер лише обчислює шляхи — `lib/claude/index.js:6`, `docs/adr/0001-read-only-agent-home-closed-field-list.md:31` |
| ADR-0002: JSON-сховище поза agent home | Прийняте рішення, ще не реалізоване: `lib/store.js` і `AGENT_OPS_HOME` у runtime відсутні — `docs/adr/0002-dashboard-store-outside-agent-home.md:29`, `server.js:4` |
| ADR-0003: SSR, CSP, стан у URL | SSR і CSP реалізовані; query-фільтрів і GET-форм ще немає — `views/layout.js:66`, `server.js:17`, `docs/adr/0003-server-rendered-html-csp-state-in-url.md:31` |
| ADR-0004: спільні semantic tokens і системна тема | Ранній script, localStorage і системний fallback є. Водночас CSS має допоміжні dark-only `--dark-*`, хоча ADR забороняє кольори, визначені лише в темному блоці — `public/theme.js:8`, `public/style.css:78`, `docs/adr/0004-theme-same-tokens-system-first.md:31` |
| ADR-0005: кольори проєктів за рангом | Палітра є, алгоритму ранжування / `assignColors` ще немає; коментар CSS випереджає реалізацію — `public/style.css:29`, `lib/claude/index.js:14`, `docs/adr/0005-project-colors-by-rank.md:26` |
| ADR-0006: in-memory memo за path/size/mtime | Прийнята майбутня стратегія; runtime-статистики, memo й eviction ще немає — `docs/adr/0006-in-memory-memo-no-persisted-cache.md:27`, `lib/claude/index.js:6` |
| ADR-0007: статична датована таблиця цін | Прийняте рішення; `lib/pricing.js`, оцінки вартості й `asOf` ще не реалізовані — `docs/adr/0007-pricing-static-dated-table-estimate.md:28`, `docs/roadmap.md:25` |
| Source registry | Коментар обіцяє новий адаптер без зміни `server.js` і описує `listSessions/readSession`. Фактично потрібен імпорт, validator перевіряє лише `id/label/home`; правильною поточною вимогою є `AGENTS.md:48` — `lib/sources.js:3`, `lib/sources.js:8`, `lib/sources.js:13`, `server.js:4` |
| Дизайн-канон / sparkline | Канон задає 120×22; CSS `.spark` має ширину 160px. Повного renderer ще немає — `docs/design-system.md:60`, `public/style.css:366`, `server.js:22` |
| Roadmap | Усі пʼять кроків мають статус `idea`. Поточна головна прямо повідомляє, що зріз ще не підключено — `docs/roadmap.md:23`, `server.js:22` |

Фактична схема власного сховища, версіонування даних і міграції ще не визначені реалізацією.
Автоматичних перевірок браузерних взаємодій немає: чинні тести перевіряють HTML і статичні
ресурси через HTTP — `test/skeleton.test.js:21`.
