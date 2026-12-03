---
id: "T11"
title: "Перевірити належність і версію HTML-фрагмента"
layer: "ui"
deps: ["T10"]
blocks: ["T12"]
acs: ["AC-11", "AC-15", "AC-16"]
files_hint: ["public/session-index.js", "test/session-index-client.test.js"]
owner: "maintainer"
estimate: "6h"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T11 — Перевірити належність і версію HTML-фрагмента

## Place in the sequence

- **Blocked by:** T10 — Підключити обидва джерела до сторінки й HTML-фрагмента.
- **Blocks:** T12 — Оновлювати видиму вкладку послідовними запитами. **Wave:** 8.
- **Lane:** T12 (`public/session-index.js`, `test/session-index-client.test.js`) — виконувати послідовно при перетині файлів.

## Why (user story)

> **As a** розробник
> **I want** автоматично бачити зміни та їхню давність
> **So that** стежити за записаними журналами без ручного перезавантаження.
>
> — `spec.md §4, US-03, verbatim` · [повний текст](../spec.md)

Внесок задачі: перевірити належність і версію html-фрагмента; обсяг обмежено наведеним checklist.

## Inlined context

> Погоджений напрям — спільний індекс із незалежними станами джерел і видимою свіжістю даних. Недавня зміна журналу не означає, що агент зараз працює, чекає чи завершив роботу.
>
> — `spec.md §1, погоджений напрям, verbatim` · [повний текст](../spec.md)

> Незмінні технічні обмеження з AGENTS.md і чинних ADR: `CLAUDE_HOME` та `CODEX_HOME` із типовими `~/.claude` та `~/.codex` лише читаються; сервер слухає тільки `127.0.0.1`, CSP не послаблюється, залежність лишається одна — `express`. Зберігаються синхронний файловий доступ, серверний HTML, відсутність бази даних, збірки фронтенду та дискового кешу. Тести й demo задають обидва синтетичні джерела й не мають fallback на справжню домашню теку. Ці обмеження визначають рамки проєктування, а не нові продуктові можливості.
>
> — `spec.md §6.1, незмінні технічні межі, verbatim` · [повний текст](../spec.md)

> | `public/session-index.js` | New | Послідовні запити фрагментів, видимість вкладки, перевірка належності й версії, транспортна застарілість, збереження форми та фокусу |
>
> — `sad.md §5, межі модулів, verbatim` · [повний текст](../sad.md)

> Належність відповіді перевіряється для конкретного перегляду, а не лише за збігом значення джерела: повернення до попереднього вибору також не дозволяє старішій відповіді відкочувати новіший стан.
>
> — `sad.md §6, runtime-гілка, abridged` · [повний текст](../sad.md)

> **Chosen:** Дві поверхні: `backend-service` і `web-frontend`. У `sad.md` записуємо `target_surfaces: [backend-service, web-frontend]`; C4 §5 показує локальний сервер і браузерний UI. Поділ допомагає явно перевірити обмін між сервером і браузером та не втратити UI-роботу на подальших стадіях.
>
> — `adr/0001-declare-server-and-browser-as-owned-surfaces.md §Decision outcome, ADR-0001, verbatim` · [повний текст](../adr/0001-declare-server-and-browser-as-owned-surfaces.md)

> **Chosen:** Серверні HTML-фрагменти. Серверний renderer готує один узгоджений блок результату, що містить рядки, кількості, стани джерел і час перевірки. Локальний браузерний скрипт замінює цей блок, зберігаючи форму вибору та фокус.
>
> — `adr/0002-render-index-updates-as-server-html-fragments.md §Decision outcome, ADR-0002, verbatim` · [повний текст](../adr/0002-render-index-updates-as-server-html-fragments.md)

> **Chosen:** Послідовні періодичні запити з паузою 2 секунди після завершення попереднього запиту. Для однієї вкладки одночасно активний не більше ніж один цикл оновлення. Початкова серверна сторінка залишається придатною до роботи без запуску JavaScript.
>
> — `adr/0005-poll-visible-index-views-with-version-guards.md §Decision outcome, ADR-0005, verbatim` · [повний текст](../adr/0005-poll-visible-index-views-with-version-guards.md)

> | loading | **N/A: окремий вигляд завантаження відсутній.** Початковий HTML приходить готовим; під час запиту фрагмента попередній результат лишається видимим, форма доступна. Без скелетона, спінера й блокування контролів. SAD §4 ADR-0002, §6 Detailed flow 3; дизайн-система §Interaction & writing conventions. | Shell (`layout()`); Toolbar; Data table (`.table-wrap` + `table`); Focus ring | [WF-01](../screens.md#wf-01), [WF-08](../screens.md#wf-08) — незмінний попередній вигляд |
> | error / transport-stale | Збій мережі, неуспішний HTTP чи непридатне тіло поточного оновлення. Увесь попередній блок із рядками, кількостями й часами зберігається; пояснення застарілості результату не підміняє серверні стани джерел. AC-15; SAD §6 Detailed flow 3; контракт `x-html-contract.application`. | Note; Page heading + summary (`h1` + `.sub`); Data table (`.table-wrap` + `table`); Toolbar | [WF-06](../screens.md#wf-06) |
> | success | Прийнятий актуальний результат замінює блок узгоджено й знімає транспортну застарілість. Повна перевірка джерела повертає `default` або `empty` та прибирає його застарілі рядки; часткове відновлення лишає `partial`. Окремого повідомлення успіху немає. AC-08/11/14/15; SAD §6 Detailed flow 3–4; HTTP 200. | Page heading + summary (`h1` + `.sub`); Data table (`.table-wrap` + `table`); Empty state (`empty()`) | [WF-08](../screens.md#wf-08), повернення до [WF-01](../screens.md#wf-01) / [WF-02](../screens.md#wf-02) / [WF-04](../screens.md#wf-04) |
>
> — `screens.md §Screens / SCR-01 / State table, SCR-01: loading, error / transport-stale, success; WF links rebased, abridged` · [повний текст](../screens.md)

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
> | `selection`, `limit` | Як у допустимому `IndexResult` | Відповідають URL і нативній формі | За невідомого джерела polling не починається |
> | `generation` | `number` | Монотонне ціле в межах документа | Зміна перегляду робить старі відповіді непридатними навіть після повернення до тих самих значень |
> | `acceptedVersion` | `{ runId: string, revision: number } \| null` | `null` до першого прийнятого результату | Порівняння revision тільки в межах одного запуску |
> | `transportStale` | `boolean` | `true` за збою отримання поточного результату | Окремо від серверної застарілості рядків |
>
> — `data-model.md §Entities, BrowserView, verbatim` · [повний текст](../data-model.md)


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

> application: |
>     Один активний запит на вкладку. Перед запитом браузер фіксує BrowserView.generation,
>     selection та ефективний limit у замиканні; generation не надсилається серверу.
>     Приймається тільки HTTP 200 із text/html і одним коректним коренем, допустимими
>     атрибутами та selection/limit, що збігаються із зафіксованим і поточним переглядом.
>     Покоління також має залишатися чинним, навіть після повернення до тих самих значень.
>     У межах acceptedVersion.runId revision не може бути меншою за вже прийняту.
>     Новий runId починає нову послідовність; токени не порівнюються лексично.
>     Після переходу на новий runId відповіді попередніх запусків відкидаються.
>     Початковий блок задає acceptedVersion. Невідповідну перегляду/старішу відповідь
>     відкидають без зміни даних. Мережевий збій, непридатний HTML чи неуспішний статус
>     поточного запиту залишає попередній блок і його час, виставляє transportStale
>     та безпечне пояснення; збій нечинного покоління ігнорується.
>     transportStale — браузерний стан, його не підміняють серверним stale рядка.
>     Прийнятий результат знімає транспортну застарілість, але зберігає стан джерел.
>     Наступний цикл починається через 2 секунди після завершення попереднього тільки
>     у видимій вкладці з допустимим джерелом. Приховування прибирає таймер; після
>     повернення перевірка починається одразу після завершення/скасування активного запиту.
>
> — `contracts/openapi.yaml §x-html-contract.application, перевірка та цикл, verbatim` · [повний текст](../contracts/openapi.yaml)

## Acceptance criteria

### AC-11 (US-03) — cross-context

> **Given** зміна вибору джерела або ліміту відбулася, поки попереднє оновлення ще тривало
> **When** результат попередньої перевірки надходить пізніше
> **Then** він не підміняє рядки, кількості й час перевірки поточного перегляду; показані дані відповідають поточному вибору, а старіший результат не відкочує вже показаний новіший стан.
>
> — `spec.md §5, AC-11, verbatim` · [повний текст](../spec.md)

### AC-15 (US-04) — error

> **Given** розробник уже бачив успішний результат, а наступне оновлення не може перевірити джерело або отримати новий результат
> **When** виникає помилка оновлення
> **Then** останні перевірені дані зберігаються з явною позначкою застарілості, часом їхньої останньої перевірки й поясненням збою; недоступне джерело не стає порожнім, а доступне продовжує оновлюватися. На першому відкритті без попередніх даних показується стан помилки. Після відновлення доступу індекс автоматично повертається до актуального стану.
>
> Це правило стосується збою перевірки джерела або отримання її результату загалом; якщо перевірено лише частину джерела, склад рядків і лічильники визначає AC-14.
>
> — `spec.md §5, AC-15, verbatim` · [повний текст](../spec.md)

### AC-16 (US-05) — authorization

> **Given** у джерелі є посилання на дані поза налаштованими домашніми теками або значення, схоже на виконувану розмітку
> **When** розробник відкриває індекс
> **Then** сторонні дані не стають доступними через індекс, текст значень не запускає дій, а робоча тека показується як дані без обходу чи виконання.
>
> — `spec.md §5, AC-16, verbatim` · [повний текст](../spec.md)

## Checklist

- [ ] У `public/session-index.js` реалізувати інертний до T12 механізм перевірки/застосування відповіді з тестовим доступом без нових залежностей; таймер і підключення сторінки лишаються T12.
- [ ] Приймати лише 200 text/html, рівно один section#session-index-result і валідні data-* атрибути; fragment без форми/layout/script/обробників. Перевіряти скінченні числа, boolean literals, додатну safe-integer revision та дозволені null.
- [ ] Порівнювати captured selection/ефективний limit/generation з поточними. Початковий блок задає acceptedVersion; у тому самому runId revision не зменшується; новий runId починає нову послідовність, попередній після цього не приймається.
- [ ] Застосовувати рядки/кількості/стани/час одним replace; не переписувати форму чи фокус. Збій поточного запиту зберігає блок/час і додає transport-stale Note; збій нечинного покоління ігнорується. Прийнятий результат прибирає тільки transport warning.
- [ ] У `test/session-index-client.test.js` через node:test з контрольованим DOM/відповідями перевірити A–B–A покоління, older revision, run restart/retired run, повторний root, malformed attrs/HTML/content-type/status та stale/успішне відновлення. Реальний DOM окремо перевірить T14.

## Edge cases

| Case | Behaviour |
|---|---|
| Повернення A–B–A | Стара відповідь A не проходить generation, хоча selection збігається. |
| Новий запуск і revision=1 | Прийняти, надалі відкинути відповіді попереднього runId. |
| Старий/чужий результат | Відкинути без зміни рядків, кількостей, часу й поточного warning. |
| Поточне тіло непридатне | Попередній блок і час зберігаються з transport-stale Note. |

— `spec.md §5, AC-11, AC-15, AC-16, abridged` · [повний текст](../spec.md); `sad.md §6, runtime-гілки, abridged` · [повний текст](../sad.md).

## Definition of Done

- [ ] test/session-index-client.test.js підтверджує валідацію фрагмента, generation/runId/revision та збереження блока й часів при відмові; npm run verify проходить.
- [ ] Усі наведені Hard Rules дотримано; код і коментарі англійською, ESM/named exports, синхронний node:fs, без нових залежностей.
- [ ] Перед комітом виконано `npm run verify`; фактичний результат записано без підміни невиконаних browser/load/security перевірок. Окремих lint/vet команд у репозиторії немає.

Оцінка: 6 год; context_budget: M (109 непорожніх рядків від Why до кінця Acceptance criteria). Повні джерела потрібні лише при розбіжності; для коду спершу відкрити правила відповідної зони AGENTS.md.
