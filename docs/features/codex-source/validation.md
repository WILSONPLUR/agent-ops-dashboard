# Validation — codex-source

Початкова перевірка: 2026-12-02; доповнення: 2026-12-03. Гілка: `codex/codex-source`. Стан коду: T1–T16 реалізовано;
native hidden/return AC-10 підтверджено окремим запуском Safari WebDriver.
Це не незалежне review й не рішення про випуск. Roadmap лишається `building`.

## Environment

Apple M1 Pro, arm64, Darwin 27.2.0, Node v22.23.1. Chrome 158.0.8127.91;
Playwright узято з уже встановленого застосунку, без залежностей репозиторію.
Усі прийняті нижче запуски використовували синтетичні fixtures/disposable homes.
Linux/Windows і CI Node 24/26 в цьому сеансі не запускалися.

## Unit / HTTP gate

Команда: `npm run verify` (через RTK). Останній запуск: exit 0, **70 tests, 70 pass, 0 fail,
0 skipped**. Preverify закріпив mtime 11 fixture-файлів. Окремого lint/vet/build
немає; Docker-інтеграційного контуру в репозиторії немає. HTTP-тести виконано
локально на loopback з дозволом sandbox, не підмінено статичними перевірками.

Покрито registry report, обидва synthetic home, формати Codex, дублікати,
independent source/home snapshots, stale/full recovery, source/limit query,
глобальний порядок, часові межі recentlyModified, SSR/fragment, клієнтські
generation/runId/revision guards і керований visible/hidden цикл.

## Security / privacy

[Preflight](security-review.md) виконано перед reader. T13:
`node --test test/codex-source-acceptance.test.js` і повні ворота.
У прийнятому повному gate — exit 0. Додано незалежний manifest oracle,
runtime observer обох коренів і fd lifecycle/позицій/сумарних байтів.

Перевірено обидва опорні різновиди CLI/vscode, LF на байті 1 048 576 і за межею,
EOF без LF, невірний перший рядок, довгий хвіст, невідомий/службовий source,
відмови open/fstat/realpath/read, підміну fd/предка й symlink. На звичайному
першому рядку зчитано точно його довжину включно з LF, жодного байта хвоста.
Попередня реалізація читала 4096 замість 170 байтів; тест відтворив помилку,
reader виправлено в `f62b546` на однобайтові readSync з явними позиціями.

Для спостережуваних обох HTTP-поверхонь: 0 заборонених файлових операцій,
0 незакритих відстежуваних fd, 0 зовнішніх мережевих спроб, 0 application logs,
0 контрольних PRIVATE-маркерів у HTML; bytes/mode/mtime синтетичних джерел
не змінено. Claude JSONL не відкривається. Невідомий числовий fd, write-open
та читання після LF відхиляються самим test observer.

Обмеження доказу: перед оновленням T15 агент помилково запустив старий load-скрипт
без явного synthetic `CODEX_HOME`. Скрипт задавав лише `CLAUDE_HOME`; він завершився
exit 1 на старому HTML-селекторі `0 !== 1000`. Ізоляцію того запуску не підтверджено,
його не включено до privacy/load PASS. Текст журналів у виводі не з'явився.
Після виправлення обидва home задаються до server import, включно з командним рядком.

## Browser acceptance

Команда (шляхи до наявних інструментів належать цьому середовищу):

```sh
PLAYWRIGHT_MODULE=/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright/index.mjs \
PLAYWRIGHT_CHROMIUM_EXECUTABLE='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' \
node --test test/session-index-browser.check.js
```

Exit 0 для Chrome suite, 1 test / 1 pass; тривалість 73 126 мс. Цей окремий
запуск не охоплював native hidden; його перевірено нижче в Safari.

Матриця: 500 Claude + 500 Codex, JS on/off × 360/1280 px × light/dark — 8 конфігурацій.
У кожній 1000 рядків, сім колонок, повні hostile cwd як текст, 0 виконуваних
вставок, ширина документа не перевищує viewport. Перевірено GET/JS форму,
повторне відкриття URL, Refresh, invalid limit/source, відсутність polling для
unknown source, збереження незастосованого поля й фокусу під час polling.
0 pageerror, 0 зовнішніх запитів. Перевірено реальний DOM parser/guards,
нижчу revision, новий/retired runId та затриману мережеву відповідь A–B–A.

| Сценарій | Фактичний час, мс | Межа |
|---|---:|---:|
| Перше наступне автооновлення | 2320,23 | ≤5000 |
| Claude create / edit / delete | 2305,45 / 2266,92 / 2282,30 | ≤5000 кожний |
| Codex create / edit / delete | 2296,34 / 2320,73 / 2304,50 | ≤5000 кожний |
| Partial stale / repair | 2294,82 / 2298,41 | ≤5000 кожний |
| Transport failure / recovery | 1957,82 / 2296,43 | ≤5000 кожний |
| Root unavailable / recovery | 1972,96 / 2349,94 | ≤5000 кожний |
| Missing / empty / home recovery | 1964,19 / 2017,81 / 2407,67 | ≤5000 кожний |
| A–B–A після відпускання затриманої відповіді | 271,55 | Без відкату блока |

### Попередні спроби native hidden

Ізольований Chrome повертав `document.visibilityState="visible"` для фонової
сторінки й після CDP minimize. Перевірено headless/headed, focus emulation off,
окремі вкладки та disposable persistent profile; особистий профіль не використовувався.
DOM-властивість visibilityState для отримання PASS не підміняли. Unit-тест
доводить керовану паузу/повернення та один активний запит, проте не замінює
реального браузерного доказу 0 нових циклів hidden і відновлення ≤5 секунд.
Також точні 0/60-секундні межі recentlyModified доведено unit-тестами; повна
браузерна часова матриця AC-09 на той момент ще не була виконана.

## Перевірка виправлень 2026-12-03

Два дефекти з незалежного review відтворено окремими GOOD-red unit-тестами: повернення видимої вкладки чекало затриманий запит (`1 !== 2`, AC-10), а порожній HTML-фрагмент із коректними атрибутами приймався (`true !== false`, AC-15). Після виправлення `node --test test/session-index-client.test.js`: 5/5 pass. Браузерна перевірка через ізольований Chrome: exit 0, 1/1 pass, 81 916 мс. Справжній DOM parser відхилив неповний фрагмент; подія `visibilitychange` під час затриманого запиту дала новий результат за 309,16 мс без очікування старої відповіді. Це перевірка браузерної події, але не native hidden state.

У браузері додатково перевірено давність зміни: журнал віком 30 секунд мав ознаку `Recently modified`, журнали віком понад 60 секунд і з майбутнім mtime її не мали; після переведення першого за межу 60 секунд ознака зникла за 2250,52 мс. На цьому запуску точні межі 0/60 секунд доводили лише unit-тести; наступний окремий browser check закрив цю прогалину.

Пізніший окремий browser check `test/session-index-time-browser.check.js` на Chrome 158: exit 0, 1/1 pass. Він фіксує час сервера до імпорту застосунку й використовує тимчасові синтетичні home. У справжньому DOM позначка є рівно на 0 і 60 секундах, відсутня на 61 секунді й для майбутнього mtime; `Stale; Recently modified` показано для частково недоступного джерела, а після виходу за 60 секунд позначка зникає на наступному polling. 0 зовнішніх запитів, 0 `pageerror`. Це закриває часову матрицю AC-09, але не native hidden/return AC-10.

Додаткова спроба у звичайному Chrome з двома локальними демо-вкладками показала `document.visibilityState="visible"` для обох, тому не зарахована як hidden acceptance. Safari WebDriver спочатку відмовив у створенні сесії через вимкнене `Allow remote automation`; подальший успішний запуск наведено нижче.

### Виправлення після повторного review

Два функціональні findings повторного review відтворено GOOD-red unit-тестами: частково неповний фрагмент приймався (`true !== false`, AC-15), а зміна перегляду не скасовувала старий запит (`false !== true`, AC-04/AC-11). Виправлення `dd7ade9` перевіряє клітинки, діагностику обох джерел, заголовки, час результату й закриття кореня; зміна перегляду скасовує попередній запит та одразу запускає новий. Запізнілий старий результат не замінює поточний.

Додатковий GOOD-red тест виявив, що час в іншій частині блока міг приховати відсутність `<time>` у завершальному абзаці (`true !== false`). Виправлення `f80bb5d` прив'язало перевірку до останнього абзацу. `node --test test/session-index-client.test.js`: exit 0, 9/9 pass. Ізольований Chrome 158: exit 0, 1/1 pass, 81 326 мс; реальний DOM відхилив неповні варіанти, а новий перегляд із затриманим старим запитом з'явився за 315,32 мс до відпускання старої відповіді. 0 зовнішніх запитів і 0 `pageerror`. `npm run verify` після останньої зміни: exit 0, **70 pass / 0 fail**. Незалежний повторний review нового diff ще не виконувався.

### Native Safari hidden/return — PASS

Команда: `node /private/tmp/codex-safari-native-check.mjs` через RTK; exit 0 на
Node v22.23.1 / macOS 27.2.1 / Safari WebDriver. Успішний запуск виконано
тимчасовим сценарієм у `/private/tmp`, після чого його перенесено в
`test/session-index-native-browser.check.js` без зміни перевірок (лише відносний
import і вилучення діагностичних рядків). Версію з репозиторію окремо не запускали,
бо налаштування Safari вже повернуто. Обидва home були одноразовими синтетичними теками.
Safari був активним на робочому столі. В окремій вкладці зафіксовано
`visibilitychange: hidden` на 152 мс; після 3,5 секунди й створення нового
синтетичного журналу — `visible` на 3695 мс. Під час hidden не розпочато жодного
fetch; після повернення fetch стартував у visible, новий рядок з'явився через
**7 мс** після події visible (межа ≤5000 мс). На початку й наприкінці стан був
visible. Перевірка не підміняла `document.visibilityState`. Тимчасово увімкнені
Safari `Allow remote automation and external agents` та `Show features for web
developers` після тесту вимкнено й перевірено через CuaDriver.

Перший запуск gate після додавання сценарію мав exit 1 лише через зайнятий порт
4180 попереднім синтетичним demo (69 pass / 1 fail). Підтверджений процес
`node scripts/demo.mjs` зупинено; повторний `npm run verify` завершився exit 0:
70 pass / 0 fail. Це останній результат gate; тест Safari є окремим acceptance,
до звичайного `verify` він не входить.

`npm run verify` в sandbox: exit 1, 57 pass / 7 fail через заборону loopback (`EPERM`). Із дозволом loopback, але до звільнення порту: exit 1, 65 pass / 1 fail; єдина невдача — `test/demo.test.js`, оскільки порт 4180 займав наявний `npm run demo` (`EADDRINUSE`). Після дозволу власника демо коротко зупинено: `npm run verify` завершився з **exit 0, 66 pass / 0 fail**. Демо відновлено; новий процес слухає `127.0.0.1:4180` на синтетичних фікстурах.

## Load acceptance

Команда:

```sh
CLAUDE_HOME=fixtures/claude-home CODEX_HOME=fixtures/codex-home node scripts/check-session-index.mjs
```

Exit 0. Disposable набір: 500 Claude + 500 Codex (250 CLI, 250 vscode з alternate
іменем), 1000 кандидатів/унікальних сесій, 10 Claude-проєктів. Початкові Codex
рядки 245–248 байтів, сумарно 123 250; хвіст кожного файла 65 536 байтів.
30 послідовних `GET /?source=all&limit=1000`, кожного разу повністю отримано HTML
з 1000 рядків. Вимірювання охоплює HTTP, обхід, reader, snapshots і SSR.

Перше читання **268,423917 мс** залишається у вибірці. Nearest-rank p95:
відсортований масив, index 28; **275,353916 мс ≤500 мс**. Без окремого прогріву.
Усі 30 тривалостей у мс, у початковому порядку:

```text
268.423917, 306.167708, 273.808459, 244.984916, 239.366750,
232.098083, 227.280834, 244.870084, 226.714292, 221.354916,
223.327291, 224.063334, 224.588459, 232.666667, 247.437542,
239.917459, 233.933834, 229.633833, 238.239667, 231.385375,
234.006583, 236.948125, 270.001459, 275.353916, 243.609917,
230.202000, 233.542375, 223.952291, 220.419542, 225.095500
```

Поза timed phase незалежний oracle підтвердив глобальний порядок і всі 1000 рядків.
Observer виміряв точно 123 250 байтів початкових записів; хвости не прочитано.
0 writes/network/logs/leaks, 0 відкритих відстежуваних fd; SHA-256/mode/mtime/size
всіх 1000 файлів до/після збіглися. Це локальний доказ для наведеного набору,
не гарантія для 500 початкових записів по 1 MiB чи інших ОС.

## Handoff

T14 закрито окремими Chrome, часовим і native Safari acceptance; T16 оновлює цей
звіт та статуси в [tracker](tasks/tracker.md) і [tasks.json](tasks.json).
README й architecture-map описують фактичний код. Наступний крок — незалежний
`/sdd:review codex-source`, потім `/sdd:ship codex-source`. Merge/push/ship у
цьому запуску не виконувалися.

## Review fixes — 2026-12-03

Після наступного незалежного review guard для AC-15 посилено: кожна клітинка
Modified/Verified має містити власний `<time datetime>`, а рядок діагностики
кожного джерела — очікувану кількість часових елементів. Регресійний unit-тест
спочатку впав на відсутньому часі Modified (`true !== false`), після виправлення
`test/session-index-client.test.js`: 10/10 pass. Повний `npm run verify` з доступом
до loopback: **71 pass / 0 fail**. Chrome DOM suite після додавання двох випадків
відсутнього часу: exit 0, 1/1 pass; 8/8 конфігурацій 360/1280 px × light/dark ×
JS on/off, 0 зовнішніх запитів, 0 `pageerror`.

Native Safari check розширено за `test-plan.md:194` і запущено з тимчасовими
синтетичними home: `rtk node test/session-index-native-browser.check.js`, exit 0.
Обидва випадки — без активного запиту та з утриманим запитом на момент
приховування — дали реальний `visibilitychange: hidden`, приховану фазу понад
10 секунд, **0 fetch у hidden**, і появу нового рядка через **6 мс** після
`visible` (кожний випадок; межа ≤5000 мс). Запізнілий скасований запит не
підмінив результат. Для запуску власник увімкнув Safari remote automation;
після тесту `Allow remote automation and external agents` і `Show features for
web developers` вимкнено та перевірено через CuaDriver.
