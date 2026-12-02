---
id: "T8"
title: "Зібрати SCR-01 із формою й узгодженим HTML-блоком"
layer: "ui"
deps: ["T7"]
blocks: ["T9"]
acs: ["AC-01", "AC-02", "AC-04", "AC-05", "AC-06", "AC-07", "AC-09", "AC-10", "AC-16"]
files_hint: ["views/session-index.js", "public/style.css", "test/session-index-view.test.js"]
owner: "maintainer"
estimate: "6h"
context_budget: "L"   # justified: Один renderer поєднує форму, атомарний HTML-контракт і повні AC default/validation; стани відмов уже відокремлено в T9.
status: "done"
step: "COMMIT"
---

# T8 — Зібрати SCR-01 із формою й узгодженим HTML-блоком

## Place in the sequence

- **Blocked by:** T7 — Підготувати вибір, глобальний порядок і свіжість індексу.
- **Blocks:** T9 — Показати незалежні стани джерел і застарілі рядки. **Wave:** 5.
- **Lane:** T9 (`test/session-index-view.test.js`, `views/session-index.js`) — виконувати послідовно при перетині файлів.

## Why (user story)

> **As a** розробник
> **I want** бачити Claude й Codex в одному індексі з джерелом, ID, проєктом, розміром і часом зміни
> **So that** знайти потрібну розмову серед власних сесій.
>
> — `spec.md §4, US-01, verbatim` · [повний текст](../spec.md)

Внесок задачі: зібрати scr-01 із формою й узгодженим html-блоком; обсяг обмежено наведеним checklist.

## Inlined context

> Погоджений напрям — спільний індекс із незалежними станами джерел і видимою свіжістю даних. Недавня зміна журналу не означає, що агент зараз працює, чекає чи завершив роботу.
>
> — `spec.md §1, погоджений напрям, verbatim` · [повний текст](../spec.md)

> Незмінні технічні обмеження з AGENTS.md і чинних ADR: `CLAUDE_HOME` та `CODEX_HOME` із типовими `~/.claude` та `~/.codex` лише читаються; сервер слухає тільки `127.0.0.1`, CSP не послаблюється, залежність лишається одна — `express`. Зберігаються синхронний файловий доступ, серверний HTML, відсутність бази даних, збірки фронтенду та дискового кешу. Тести й demo задають обидва синтетичні джерела й не мають fallback на справжню домашню теку. Ці обмеження визначають рамки проєктування, а не нові продуктові можливості.
>
> — `spec.md §6.1, незмінні технічні межі, verbatim` · [повний текст](../spec.md)

> | `views/session-index.js` | Extend | Початковий індекс і спільний узгоджений блок результату, екранування значень і пояснення станів |
> | `views/layout.js`, `public/style.css` | Reuse / extend | Чинний каркас, CSP, токени та компоненти, без другого стилістичного шару |
>
> — `sad.md §5, межі модулів, verbatim` · [повний текст](../sad.md)

> Початковий індекс і форма працюють без сценаріїв браузера.
>
> — `sad.md §6, runtime-гілка, abridged` · [повний текст](../sad.md)

> **Chosen:** Дві поверхні: `backend-service` і `web-frontend`. У `sad.md` записуємо `target_surfaces: [backend-service, web-frontend]`; C4 §5 показує локальний сервер і браузерний UI. Поділ допомагає явно перевірити обмін між сервером і браузером та не втратити UI-роботу на подальших стадіях.
>
> — `adr/0001-declare-server-and-browser-as-owned-surfaces.md §Decision outcome, ADR-0001, verbatim` · [повний текст](../adr/0001-declare-server-and-browser-as-owned-surfaces.md)

> **Chosen:** Серверні HTML-фрагменти. Серверний renderer готує один узгоджений блок результату, що містить рядки, кількості, стани джерел і час перевірки. Локальний браузерний скрипт замінює цей блок, зберігаючи форму вибору та фокус.
>
> — `adr/0002-render-index-updates-as-server-html-fragments.md §Decision outcome, ADR-0002, verbatim` · [повний текст](../adr/0002-render-index-updates-as-server-html-fragments.md)

> | Лише успішний verify може створити хибне враження, що браузерні й часові NFR виконано | Medium | У plan-tests і звіті випуску явно відокремити node:test від браузерних і навантажувальних acceptance-перевірок. До випуску виконати їх або позначити вимоги неперевіреними, без висновку PASS | maintainer |
>
> — `sad.md §11, ризик / умова завершення, verbatim` · [повний текст](../sad.md)

> | default | Допустимий вибір, є перевірені сесії. Джерело, повний ID, проєкт, байти, UTC, пояснення представника Codex; знайдено та показано окремо. AC-01–AC-05; SAD §6 Detailed flow 1–2; HTTP 200 `IndexPage` / `IndexFragment`. | Shell (`layout()`); Page heading + summary (`h1` + `.sub`); Toolbar; Data table (`.table-wrap` + `table`); Project cell; Focus ring | [WF-01](../screens.md#wf-01) |
> | loading | **N/A: окремий вигляд завантаження відсутній.** Початковий HTML приходить готовим; під час запиту фрагмента попередній результат лишається видимим, форма доступна. Без скелетона, спінера й блокування контролів. SAD §4 ADR-0002, §6 Detailed flow 3; дизайн-система §Interaction & writing conventions. | Shell (`layout()`); Toolbar; Data table (`.table-wrap` + `table`); Focus ring | [WF-01](../screens.md#wf-01), [WF-08](../screens.md#wf-08) — незмінний попередній вигляд |
> | validation / limit | Порожній, повторений, неканонічний, дробовий, нечисловий або позамежний `limit` дає Note і чинний ліміт 50. Відсутній параметр дає 50 без Note. AC-06; SAD §6 Detailed flow 2; HTTP 200 `InvalidLimitPage`, контракт `parameters.Limit`. | Toolbar; Note; Page heading + summary (`h1` + `.sub`); Focus ring | [WF-07](../screens.md#wf-07) |
> | validation / source | Невідомий, порожній або повторений `source`: HTTP 400 `InvalidSourcePage` / `InvalidSourceFragment`. Пояснення й допустимі значення; рядків немає, знайдено/показано недоступні, автооновлення зупинено. Це не `empty` й не автоматичний вибір `all`. AC-07; SAD §6 Detailed flow 2–3; контракт `parameters.Source`. | Shell (`layout()`); Toolbar; Note; Page heading + summary (`h1` + `.sub`); Focus ring | [WF-07](../screens.md#wf-07) |
>
> — `screens.md §Screens / SCR-01 / State table, SCR-01: default, validation / limit, validation / source, loading; WF links rebased, abridged` · [повний текст](../screens.md)

> Повторно використати Shell/layout(), h1 + .sub, Toolbar/.toolbar/.control, Note/.note, Empty state/empty(), Data table/.table-wrap + table/.num/.id, Project cell/.project/.project-path і Focus ring/:focus-visible. Токени з public/style.css: --bg/--surface/--text/--accent/--warn, --s1…--s7, --font-ui/--font-data; ті самі імена для обох тем, поріг 720px і td[data-label]. Нових компонентів немає.
>
> — `../../design-system.md §Component inventory + Token source + Platform posture, повторне використання SCR-01, abridged` · [повний текст](../../../design-system.md)

> Наявний індекс / — найближчий UI-прецедент: views/session-index.js, views/layout.js і public/style.css. Vanilla CSS, локальні script, GET-форма й URL-стан; наявна спеціалізація .session-index переносить довгі ID й шляхи.
>
> — `../../architecture-map.md §Frontend / UI foundation, індекс і UI foundation, abridged` · [повний текст](../../../architecture-map.md)

Якщо зріз недостатній, неоднозначний або суперечить коду, відкрити назване джерело за посиланням і дотримуватись його. Не вигадувати відсутню вимогу.

## Data delta

No DB changes.

> | Field | Type | Constraints | Notes |
> |---|---|---|---|
> | `selection` | `'all' \| 'claude' \| 'codex' \| null` | `all` за відсутності вибору; `null` за невідомого джерела | Невідоме значення не підміняється `all` |
> | `invalidSource` | `boolean` | Узгоджений із `selection: null` | Пояснення будується з безпечних підписів/допустимих варіантів |
> | `limit` | `number` | Ціле 1–1000; типово 50 | Помилкове або порожнє введення також дає 50 |
> | `invalidLimit` | `boolean` | Відсутній параметр не є помилкою | Чинний контракт `parseLimit` зберігається |
> | `sessions` | `IndexRow[]` | Не більше `limit`; `[]` за невідомого джерела | Проєкція `VerifiedSession` плюс `recentlyModified: boolean` |
> | `total` | `number \| null` | Кількість відомих рядків вибраних джерел до ліміту | Включає застарілі; `null` за невідомого джерела |
> | `shown` | `number \| null` | Кількість показаних рядків | `sessions.length` або `null` за невідомого джерела |
> | `countsComplete` | `boolean` | `true` лише за допустимого вибору та повних поточних звітів усіх вибраних джерел | Нуль із непідтвердженою повнотою не називається порожнечею |
> | `sources` | `SourceStatus[]` | Окремий стан кожного зареєстрованого джерела | Включно з джерелом поза фільтром; без `homeKey`, функцій і внутрішніх Map |
> | `runId` | `string` | Непорожній токен, новий при кожному запуску | Генерується застосунком, без читання нових полів журналів |
> | `revision` | `number` | Додатне безпечне ціле, монотонно зростає в межах `runId` | Збільшується для кожного сформованого результату, навіть за незмінних файлів |
> | `generatedAtMs` | `number` | Скінченний час Unix у мілісекундах | Час формування результату, не заміна часів підтвердження рядків |
>
> — `data-model.md §Entities, IndexResult, verbatim` · [повний текст](../data-model.md)


## API contract

> GET / → getSessionIndex; GET /fragments/session-index → refreshSessionIndex. Обидва повертають text/html і Cache-Control: no-store; 200 для допустимого source, invalid limit і станів джерел; 400 для невідомого/порожнього/повтореного source. source=all|claude|codex (відсутній → all); limit — один канонічний запис 1–1000 (відсутній → 50, хибний → 50 + invalidLimit).
>
> — `contracts/openapi.yaml §paths + components.parameters, getSessionIndex / refreshSessionIndex, abridged` · [повний текст](../contracts/openapi.yaml)

> attributes:
>     data-selection: IndexResult.selection; null кодується порожнім рядком
>     data-invalid-source: IndexResult.invalidSource
>     data-limit: IndexResult.limit
>     data-invalid-limit: IndexResult.invalidLimit
>     data-total: IndexResult.total; null кодується порожнім рядком
>     data-shown: IndexResult.shown; null кодується порожнім рядком
>     data-counts-complete: IndexResult.countsComplete
>     data-run-id: IndexResult.runId
>     data-revision: IndexResult.revision
>     data-generated-at-ms: IndexResult.generatedAtMs
>
> — `contracts/openapi.yaml §x-html-contract.attributes, session-index-result, verbatim` · [повний текст](../contracts/openapi.yaml)

> Обидва маршрути повертають text/html; повна сторінка містить нативну GET-форму
>     action="/" з полями source та limit поза замінюваним блоком. У відповіді рівно
>     один корінь <section id="session-index-result">. Фрагмент містить лише цей
>     корінь із його нащадками, без layout, форми, script чи inline-обробників.
>     Рядки, кількості, стани й час замінюються одним блоком, форма та фокус зберігаються.
>     x-view-model описує вхід renderer, а не JSON тіло відповіді.
>
> — `contracts/openapi.yaml §x-html-contract.description, спільний HTML-блок, verbatim` · [повний текст](../contracts/openapi.yaml)

## Acceptance criteria

### AC-01 (US-01) — happy

> **Given** розробник має доступні сесії Claude та локально записані сесії застосунку Codex і Codex CLI підтримуваних форматів
> **When** розробник відкриває спільний індекс
> **Then** бачить сесії обох джерел, кожну з позначкою джерела, повним ID, проєктом, розміром у байтах і часом зміни в UTC; похідний шлях Claude має явну позначку, а проєкт Codex береться з робочої теки того самого перевіреного файла, що представляє розмову за AC-02, без виведення з календарної теки зберігання.
>
> — `spec.md §5, AC-01, verbatim` · [повний текст](../spec.md)

### AC-02 (US-01) — domain invariant

> **Given** одна розмова Codex має кілька файлів журналу, а різні джерела можуть мати однаковий ID
> **When** розробник переглядає індекс
> **Then** бачить один рядок на розмову в межах джерела; розмір і час беруться з найновішого за часом зміни серед перевірених файлів цієї розмови, що пояснено в індексі; однакові ID різних джерел лишаються окремими рядками з різними позначками. Файл, який не вдалося перевірити, не бере участі у виборі, навіть якщо його час зміни новіший: показується найновіший перевірений файл, пропущений враховується у кількості пропусків, а результат джерела позначається як частковий за AC-14. Якщо цього разу жодного файла розмови не перевірено, до її раніше відомого рядка застосовується правило збереження застарілих даних з AC-14. За однакового часу вибір файла стабільний між незмінними переглядами.
>
> Проєкт Codex береться з того самого вибраного файла, що й розмір та час. Якщо файли однієї розмови містять різні робочі теки, показується робоча тека вибраного файла; після зміни вибраного файла показаний проєкт може змінитися.
>
> — `spec.md §5, AC-02, verbatim` · [повний текст](../spec.md)

### AC-04 (US-02) — happy

> **Given** розробник відкрив індекс
> **When** розробник обирає всі джерела, Claude або Codex
> **Then** рядки та кількість знайдених сесій відповідають вибору; типово обрані всі джерела, а вибір зберігається після ручного й автоматичного оновлення та повторного відкриття адреси поточного перегляду. Стани джерел відрізняються від кількості відібраних рядків і лишаються підписаними своїми джерелами.
>
> — `spec.md §5, AC-04, verbatim` · [повний текст](../spec.md)

### AC-05 (US-02) — domain invariant

> **Given** вибрані джерела разом містять більше сесій, ніж обраний ліміт
> **When** розробник переглядає індекс
> **Then** бачить найновіші сесії вибраного набору спочатку, до застосування загального ліміту; при однаковому часі порядок стабільний за ідентифікатором джерела, потім ID сесії. Видно кількість знайдених і показаних сесій, і скорочення списку не виглядає відсутністю решти.
>
> — `spec.md §5, AC-05, verbatim` · [повний текст](../spec.md)

### AC-06 (US-02) — error

> **Given** розробник може обмежити кількість рядків
> **When** розробник вводить порожній, дробовий, нечисловий ліміт або число поза межами від 1 до 1000
> **Then** отримує зрозуміле пояснення і список із типовим лімітом 50; за відсутності власного значення також використовується 50, а допустиме ціле число застосовується точно.
>
> — `spec.md §5, AC-06, verbatim` · [повний текст](../spec.md)

### AC-07 (US-02) — error

> **Given** розробник відкриває збережений перегляд із невідомим джерелом
> **When** індекс перевіряє вибір
> **Then** показує пояснювальний текст про невідоме джерело та допустимі варіанти вибору. До виправлення вибору рядки сесій не показуються, кількості знайдених і показаних недоступні, а автоматичне оновлення не починається; список усіх джерел не підставляється. Цей стан явно відрізняється від підтвердженого порожнього списку.
>
> — `spec.md §5, AC-07, verbatim` · [повний текст](../spec.md)

### AC-09 (US-03) — domain invariant

> **Given** індекс знає час зміни журналу та поточний час
> **When** розробник переглядає ознаку недавньої зміни
> **Then** позначка «недавно змінена» стосується лише давності від 0 до 60 секунд включно; майбутній час не дає такої позначки, а після виходу з вікна вона зникає не пізніше наступного оновлення. Пояснення прямо вказує, що це зміна журналу, а не стан роботи агента; для застарілих даних позначка не стверджує актуальність джерела.
>
> — `spec.md §5, AC-09, verbatim` · [повний текст](../spec.md)

### AC-10 (US-03) — happy

> **Given** розробник приховав вкладку або вимкнув сценарії браузера
> **When** повертається до вкладки або оновлює сторінку вручну
> **Then** у прихованій вкладці нові цикли автооновлення не починаються, після повернення актуальний перегляд відновлюється протягом 5 секунд; без сценаріїв лишаються придатними до роботи початковий індекс, вибір джерела, ліміт і ручне оновлення.
>
> — `spec.md §5, AC-10, verbatim` · [повний текст](../spec.md)

### AC-16 (US-05) — authorization

> **Given** у джерелі є посилання на дані поза налаштованими домашніми теками або значення, схоже на виконувану розмітку
> **When** розробник відкриває індекс
> **Then** сторонні дані не стають доступними через індекс, текст значень не запускає дій, а робоча тека показується як дані без обходу чи виконання.
>
> — `spec.md §5, AC-16, verbatim` · [повний текст](../spec.md)

## Checklist

- [ ] У `views/session-index.js` додати окремий спільний result renderer і full-page body з формою поза section#session-index-result; до T10 зберегти старий renderer сумісним зі старим маршрутом.
- [ ] Зібрати SCR-01 default / validation limit / validation source / loading N/A за WF-01/07/08: Source select, Limit, Show, поточний Refresh, сім колонок Source/Session ID/Project/Bytes/Modified/Verified/Status, повні ID і UTC.
- [ ] Додати рівно десять data-* атрибутів x-html-contract.attributes з правильними null/boolean/числами; усі недовірені значення через esc(), cwd як інертний текст, пояснення представника Codex/Derived path/Working directory/Recently modified.
- [ ] У `public/style.css` повторно використати наявні компоненти й токени; data-label для кожної td, перенос повного ID/шляху й поріг 720px. Shell без статичного Source badge; не змінювати CSP, бренд чи палітру.
- [ ] У `test/session-index-view.test.js` перевірити форму поза блоком, fragment без layout/form/script/inline handlers, усі поля/атрибути, hostile текст/title та validation source без таблиці/empty/Refresh. Динамічні відмови джерел додає T9.

## Edge cases

| Case | Behaviour |
|---|---|
| Невідомий source | Вибір Choose a source, кількості unavailable, без таблиці, empty та Refresh. |
| Один ID у двох джерелах | Два інертні рядки з різним Source. |
| Розмітка в cwd, ID чи title | Екранований текст без нових елементів/дій. |
| ≤720px і довгі значення | Кожна колонка з підписом data-label залишається доступною. |

— `spec.md §5, AC-01, AC-02, AC-04, AC-05, AC-06, AC-07, AC-09, AC-10, AC-16, abridged` · [повний текст](../spec.md); `sad.md §6, runtime-гілки, abridged` · [повний текст](../sad.md).

## Definition of Done

- [ ] test/session-index-view.test.js підтверджує SCR-01 default/validation, структуру спільного блока, усі атрибути й екранування; npm run verify проходить.
- [ ] Усі наведені Hard Rules дотримано; код і коментарі англійською, ESM/named exports, синхронний node:fs, без нових залежностей.
- [ ] Перед комітом виконано `npm run verify`; фактичний результат записано без підміни невиконаних browser/load/security перевірок. Окремих lint/vet команд у репозиторії немає.

Оцінка: 6 год; context_budget: L (143 непорожніх рядків від Why до кінця Acceptance criteria). Повні джерела потрібні лише при розбіжності; для коду спершу відкрити правила відповідної зони AGENTS.md.
