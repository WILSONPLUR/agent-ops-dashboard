---
status: approved
feature_size: "M"
tool: code
updated_at: "2026-12-02"
---

# Screens — codex-source

> Канонічний маніфест екранів і станів для `tasks`, `implement` та `review`.
> Кожна UI-задача посилається на SCR id та стани цього документа. Для реалізації
> й перевірки вигляду достатньо маніфесту; зовнішніх макетів немає.

## Source

- **Tool:** `code` — із [design-system.md](../../design-system.md), без деградації інструмента.
- **File:** текстові схеми наведено нижче, без Figma чи `screens.pen`.
- **Inventory:** [ux-flows.md](ux-flows.md) §Screen inventory — один екран SCR-01;
  прогалин інвентарю немає. Поверхня UI — `web-frontend` із [sad.md](sad.md)
  §4 / `target_surfaces: [backend-service, web-frontend]`.
- **Derivation:** [spec.md](spec.md) §5, AC-01–AC-17; [sad.md](sad.md) §6,
  Critical flow 1–2 та Detailed flow 1–5; [openapi.yaml](contracts/openapi.yaml)
  `x-html-contract`, `IndexRow`, `SourceStatus`, `IndexResult` і відповіді обох GET-операцій.
- **Size / route / depth:** M / standard із `.size` / `.route`; medium із
  `.claude/sdd.local.md`. Значень за замовчуванням через відсутні файли не застосовано.
- **Review:** власник прийняв набір станів і компонування SCR-01 2026-12-02.
  Документ українською відповідно до сусідніх артефактів; інтерфейсні підписи
  англійською за дизайн-системою. Усі приклади нижче синтетичні.

## Screens

### SCR-01 — Індекс сесій

**Entry / exit.** Відкриття `/`, адреси з `source` / `limit`, надсилання GET-форми,
ручне або автоматичне оновлення залишають розробника на SCR-01. Окремих екранів
помилок, діалогів і дій над розмовою немає. Повна сторінка — `getSessionIndex`;
оновлення блока — `refreshSessionIndex` (`/fragments/session-index`).

#### State table

У таблиці `default` задає спільний каркас, решта рядків — його варіанти.
Стани джерел застосовуються незалежно до Claude Code і Codex, включно з одночасною
відмовою обох. `partial`, `missing`, `error` можуть поєднуватись із `stale`,
помилковим лімітом і здоровими рядками іншого джерела. Це композиція одного екрана.

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| default | Допустимий вибір, є перевірені сесії. Джерело, повний ID, проєкт, байти, UTC, пояснення представника Codex; знайдено та показано окремо. AC-01–AC-05; SAD §6 Detailed flow 1–2; HTTP 200 `IndexPage` / `IndexFragment`. | Shell (`layout()`); Page heading + summary (`h1` + `.sub`); Toolbar; Data table (`.table-wrap` + `table`); Project cell; Focus ring | [WF-01](#wf-01) |
| loading | **N/A: окремий вигляд завантаження відсутній.** Початковий HTML приходить готовим; під час запиту фрагмента попередній результат лишається видимим, форма доступна. Без скелетона, спінера й блокування контролів. SAD §4 ADR-0002, §6 Detailed flow 3; дизайн-система §Interaction & writing conventions. | Shell (`layout()`); Toolbar; Data table (`.table-wrap` + `table`); Focus ring | [WF-01](#wf-01), [WF-08](#wf-08) — незмінний попередній вигляд |
| empty | `available`, `complete=true`, `knownCount=0` після повної перевірки. Лише якщо весь вибраний набір підтверджено порожнім — спільний порожній стан; у змішаному наборі інше джерело лишає свої рядки. Попередні рядки цього джерела прибрано, помилки немає. AC-08/13; SAD §6 Detailed flow 4; HTTP 200. | Shell (`layout()`); Toolbar; Page heading + summary (`h1` + `.sub`); Empty state (`empty()`) | [WF-02](#wf-02) |
| missing | Немає домашньої теки або каталогу журналів: `rootState=missing`, без підтвердження порожнечі. Власне пояснення джерела; за наявності попередніх рядків застосовується `stale`. AC-13/15; SAD §6 Detailed flow 4; HTTP 200. | Shell (`layout()`); Toolbar; Note; Data table (`.table-wrap` + `table`) | [WF-03](#wf-03), [WF-05](#wf-05) за наявності попередніх рядків |
| partial | Корінь доступний, `complete=false`: пропуски файлів, невідомий формат/різновид або недоступні підтеки. Поточні перевірені рядки показано; непідтверджені попередні — `stale`. Відомі кількості з непідтвердженою повнотою. Навіть за нуля рядків порожнечу не підтверджено. AC-02/03/14; SAD §6 Detailed flow 1/4/5; HTTP 200 `PartialFragment`. | Shell (`layout()`); Toolbar; Note; Page heading + summary (`h1` + `.sub`); Data table (`.table-wrap` + `table`); Project cell | [WF-04](#wf-04) |
| error | Джерело недоступне через права або загальний збій перевірки: `rootState=unavailable`. Без попередніх рядків — пояснення помилки, без вигаданих сесій чи підтвердженої порожнечі; з попередніми — також `stale`. Інше джерело працює незалежно. AC-12/13/15; SAD §6 Detailed flow 4; HTTP 200, без нового 401/403. | Shell (`layout()`); Toolbar; Note; Data table (`.table-wrap` + `table`) | [WF-03](#wf-03), [WF-05](#wf-05) |
| stale | Попередній рядок не підтверджено частковою або невдалою перевіркою джерела: `stale=true`, власний `verifiedAtMs` збережено. Явні причина й давність; поточна спроба не стає новим підтвердженням. AC-02/14/15; SAD §6 Detailed flow 4; HTTP 200. | Note; Data table (`.table-wrap` + `table`); Project cell; Page heading + summary (`h1` + `.sub`) | [WF-04](#wf-04), [WF-05](#wf-05) |
| error / transport-stale | Збій мережі, неуспішний HTTP чи непридатне тіло поточного оновлення. Увесь попередній блок із рядками, кількостями й часами зберігається; пояснення застарілості результату не підміняє серверні стани джерел. AC-15; SAD §6 Detailed flow 3; контракт `x-html-contract.application`. | Note; Page heading + summary (`h1` + `.sub`); Data table (`.table-wrap` + `table`); Toolbar | [WF-06](#wf-06) |
| validation / limit | Порожній, повторений, неканонічний, дробовий, нечисловий або позамежний `limit` дає Note і чинний ліміт 50. Відсутній параметр дає 50 без Note. AC-06; SAD §6 Detailed flow 2; HTTP 200 `InvalidLimitPage`, контракт `parameters.Limit`. | Toolbar; Note; Page heading + summary (`h1` + `.sub`); Focus ring | [WF-07](#wf-07) |
| validation / source | Невідомий, порожній або повторений `source`: HTTP 400 `InvalidSourcePage` / `InvalidSourceFragment`. Пояснення й допустимі значення; рядків немає, знайдено/показано недоступні, автооновлення зупинено. Це не `empty` й не автоматичний вибір `all`. AC-07; SAD §6 Detailed flow 2–3; контракт `parameters.Source`. | Shell (`layout()`); Toolbar; Note; Page heading + summary (`h1` + `.sub`); Focus ring | [WF-07](#wf-07) |
| success | Прийнятий актуальний результат замінює блок узгоджено й знімає транспортну застарілість. Повна перевірка джерела повертає `default` або `empty` та прибирає його застарілі рядки; часткове відновлення лишає `partial`. Окремого повідомлення успіху немає. AC-08/11/14/15; SAD §6 Detailed flow 3–4; HTTP 200. | Page heading + summary (`h1` + `.sub`); Data table (`.table-wrap` + `table`); Empty state (`empty()`) | [WF-08](#wf-08), повернення до [WF-01](#wf-01) / [WF-02](#wf-02) / [WF-04](#wf-04) |

#### Layout and component reuse

- Порядок: Shell, заголовок `Session index`, Toolbar, узгоджений блок результату.
  У блоці: Note за потреби, підсумок кількостей і час результату, стани обох
  джерел, Data table або відповідне пояснення відсутності рядків, постійні
  пояснення походження даних і недавньої зміни. Навігація позначає індекс поточним.
- Shell використовується без статичного Source badge: зелена крапка цього
  компонента не є індикатором доступності двох джерел. Походження в кожному рядку
  й стан кожного джерела позначено текстом `Claude Code` або `Codex`.
- Toolbar складається з нативної форми `method="get" action="/"`: підписаний
  `select name="source"` (`All sources`, `Claude Code`, `Codex`), підписаний
  `input name="limit"` для цілого 1–1000, кнопка `Show`. Текстове поле з
  `inputmode="numeric"` лишає серверу перевірку неправильного значення.
  `Refresh` — звичайне посилання на поточні застосовані джерело та чинний ліміт,
  без втрати вибору; незастосована правка поля не змінює його адресу.
  Нативні поля й кнопка є елементами Toolbar, без нового складеного компонента.
- Toolbar і форма перебувають поза `section#session-index-result`, тому заміна
  фрагмента зберігає введення та фокус. Застосування форми — звичайний GET-перехід.
  Focus ring позначає всі інтерактивні елементи; повідомлення не перехоплюють фокус.
- Data table має колонки `Source`, `Session ID`, `Project`, `Bytes`,
  `Modified (UTC)`, `Verified (UTC)`, `Status`. Повний ID і шлях доступні як
  інертний текст; `title` містить екрановане повне значення, але не є єдиним
  способом прочитати ID. Довгі значення можуть переноситися. Числа вирівняно
  праворуч, ID та шляхи — шрифтом даних; решта тексту — шрифтом інтерфейсу.
- Project cell повторно використовує назву, шлях і мітку проєкту з канону.
  Шлях Claude має `*` та видиме пояснення `Derived path`; Codex показує точний
  робочий шлях із підписом `Working directory`. Календарна тека не є проєктом.
- `Verified` і `Stale` — текстові статуси рядка. До них незалежно додається
  `Recently modified`, лише коли `0 <= generatedAtMs - mtimeMs <= 60000`.
  Для застарілого рядка ця позначка не скасовує `Stale`; майбутній mtime її
  не дає. Статуси читаються без розрізнення кольору. Для актуального рядка також
  видно власний час перевірки, а не лише час зміни журналу.
- Стани джерел — звичайний підписаний текст у блоці, без карток і нових бейджів.
  Note використовується для неправильних параметрів, неповноти й відмов,
  Empty state — для підтвердженої порожнечі. Скорочення через ліміт не є Note.

#### Counts and source status

- Типово застосовано `all`, ліміт 50; явні допустимі цілі 1–1000 застосовуються
  точно. Знайдено (`total`) — усі відомі сесії вибраного набору, включно із
  застарілими; показано (`shown`) — після одного спільного ліміту.
- Таблиця впорядкована за mtime спадно, за рівності — `sourceId`, потім `sessionId`
  стабільно висхідно. Ліміт застосовано після цього порядку. Однакові ID різних
  джерел лишаються окремими рядками. Для Codex — один рядок на розмову.
- При `countsComplete=true`: `62 sessions found; showing 50. Completeness confirmed.`
  При `false`: `62 known sessions; showing 50. Completeness unconfirmed; includes stale rows.`
  Згадка stale rows додається, коли вони є. Неповні нульові кількості показуються
  як `0 known sessions; showing 0. Completeness unconfirmed.`, без `No sessions`.
  Неповнота невибраного джерела не змінює повноту кількостей здорового вибраного.
- При `invalidSource=true`: `Found: unavailable; shown: unavailable.` Замість
  нулів показано недоступність кількостей; таблиця й Empty state відсутні.
- Обидва джерела мають окремий підписаний стан незалежно від фільтра та ліміту:
  доступність (`rootState`), повнота, `knownCount`, `staleCount`, `skippedFiles`,
  `skippedDirectories`, час спроби (`attemptedAtMs`) і останньої повної перевірки
  (`lastCompleteAtMs`). Нульові лічильники також доступні текстом. За `null` часів
  або стану виводиться `Not checked` / `No complete check yet`, без вигаданої дати.
- Частковість пояснюється, наприклад: `Codex: partial result. 3 skipped files,
  1 inaccessible directory; the number of files inside is unknown.` Файли в
  непрочитаних теках не додаються до файлового лічильника.
- Усі часи позначено UTC: час спроби джерела, остання повна перевірка, власне
  підтвердження рядка, mtime та час результату (`generatedAtMs`) мають окремий
  зміст. Новий час спроби чи результату не оновлює `verifiedAtMs` stale рядка.
  Для джерела з помилкою відображається відома причина: відсутність або
  неможливість перевірки. Сирий текст системної помилки не потрібен і не виводиться.

#### Wireframes

Схеми показують композицію та зміст, а не фіксовані ширини. Спільний каркас
WF-01 застосовується до кожного варіанта; WF-02–WF-08 замінюють відповідну
частину блока. У WF-01 ID повні й синтетичні; у наступних схемах умовні
позначення рядків відсилають до того самого набору полів.

<a id="wf-01"></a>

**WF-01 — default, широкий екран (>720px).**

```text
agent-ops                                      [current nav] [theme]

Session index
[Source: All sources v] [Limit: 50] [Show]  [Refresh]

--- session-index-result --------------------------------------------
2 sessions found; showing 2. Completeness confirmed.
Result: 2026-12-02 12:00:00 UTC
Claude Code: available; complete; 1 known; 0 stale
  Skipped files: 0; inaccessible directories: 0
  Attempted: 2026-12-02 11:59:59 UTC
  Last complete check: 2026-12-02 11:59:59 UTC
Codex: available; complete; 1 known; 0 stale
  Skipped files: 0; inaccessible directories: 0
  Attempted: 2026-12-02 12:00:00 UTC
  Last complete check: 2026-12-02 12:00:00 UTC

Source      Session ID                            Project
Codex       11111111-1111-4111-8111-111111111111     demo-app
                                                  /workspace/demo-app
                                                  Working directory
Claude Code 22222222-2222-4222-8222-222222222222     demo-cli *
                                                  /workspace/demo-cli
                                                  Derived path
  (same rows continue across the table columns)
Bytes   Modified (UTC)           Verified (UTC)           Status
2048    2026-12-02 11:59:30 UTC   2026-12-02 12:00:00 UTC   Verified
                                                         Recently modified
1024    2026-12-02 11:57:00 UTC   2026-12-02 11:59:59 UTC   Verified

Claude Code: * Derived path.
Codex: project, bytes and modified time come from the newest verified
file for the conversation; equal times use a stable file selection.
Recently modified: journal changed within 0-60 seconds; this is not
agent activity or confirmation that stale data is current.
--------------------------------------------------------------------
Read-only
```

При більшій кількості даних підсумок може бути `62 sessions found; showing 50`.
Форма дає збільшити ліміт до 1000; безлімітного `All N` поверх цієї межі немає.
Спільний ID у двох джерелах усе одно дає два рядки з різним `Source`.
Відомі архівні й службові записи не додають рядків чи окремих UI-повідомлень;
невідомий різновид дає пропуск та WF-04.

**WF-01 — вузький екран (≤720px), усі стани.**

```text
agent-ops                   [theme]
[navigation wraps]

Session index
Source [All sources v]
Limit  [50] [Show]
[Refresh]

[Note, when applicable, wraps]
2 sessions found; showing 2.
Completeness confirmed.
Result: 2026-12-02 12:00:00 UTC
[Claude Code status and times]
[Codex status and times]
----------------------------------
Source         Codex
Session ID     11111111-1111-4111-
               8111-111111111111
Project        demo-app
               /workspace/demo-app
               Working directory
Bytes          2048
Modified (UTC) 2026-12-02
               11:59:30 UTC
Verified (UTC) 2026-12-02
               12:00:00 UTC
Status         Verified
               Recently modified
----------------------------------
[next session with the same labels]
[persistent explanations wrap]
Read-only
```

Поріг і перетворення таблиці — із дизайн-системи: кожна `td` має `data-label`,
на вузькому екрані утворює підписаний рядок. Порядок і доступність дій ті самі.
Довгі ID та шляхи переносяться; жодна обов'язкова колонка не зникає. Стан не
передається лише кольором. Ті самі компоненти й семантика діють в обох темах;
окремих мобільних або темних SCR немає.

<a id="wf-02"></a>

**WF-02 — empty.**

```text
[same heading and Toolbar]
0 sessions found; showing 0. Completeness confirmed.
Result: 2026-12-02 12:00:00 UTC
Claude Code: available; complete; 0 known; 0 stale
Codex: available; complete; 0 known; 0 stale
[zero skip counters, attempted and complete-check times per source]
+------------------------------------------------------------------+
| No sessions found in the selected sources after a complete check. |
+------------------------------------------------------------------+
[persistent explanations]
```

Рамку рендерить Empty state (`empty()`), без Note про помилку. За вибору лише
Codex текст називає Codex. Якщо інше джерело входить до поточного вибору й має
рядки, його таблиця лишається, а порожнечу Codex пояснює його власний стан.
Повна порожня перевірка очищає
попередні сесії цього джерела.

<a id="wf-03"></a>

**WF-03 — missing / error без попередніх рядків.**

```text
[same heading and Toolbar; Source: Codex]
[Note] Codex: source missing. The configured home or session directory
       is absent. No verified data is available; emptiness is unconfirmed.
0 known sessions; showing 0. Completeness unconfirmed.
Codex: missing; incomplete; 0 known; 0 stale
  Attempted: 2026-12-02 12:00:00 UTC
  Last complete check: No complete check yet
  Skipped files: 0; inaccessible directories: 0
[Claude Code retains its own independently labelled status]
[no session rows; no confirmed-empty box]
```

Для `error` смужка змінюється на `Codex: unavailable. Could not check the
source. No verified data is available; emptiness is unconfirmed.` Відмова
доступу й загальний збій використовують безпечне `Could not check the source`,
без системного тексту й шляхів помилки або нового поля причини у SourceStatus.
Якщо вибрано всі
джерела, здорові сесії Claude показуються як звичайна таблиця й входять до
відомих кількостей. Якщо відмовили обидва, кожне має власну Note і власні часи.

<a id="wf-04"></a>

**WF-04 — partial із перевіреними й stale рядками.**

```text
[same heading and Toolbar; Source: All sources]
[Note] Codex: partial result. 3 skipped files, 1 inaccessible directory;
       the number of files inside is unknown. Unconfirmed rows retained.
3 known sessions; showing 3. Completeness unconfirmed; includes stale rows.
Claude Code: available; complete; 1 known; 0 stale
Codex: available; incomplete; 2 known; 1 stale
  Skipped files: 3; inaccessible directories: 1
  Attempted: 2026-12-02 12:00:00 UTC
  Last complete check: 2026-12-02 11:55:00 UTC
[table]
Source      Session ID   ... Verified (UTC)           Status
Codex       [full ID A]  ... 2026-12-02 12:00:00 UTC   Verified
Claude Code [full ID B]  ... 2026-12-02 12:00:00 UTC   Verified
Codex       [full ID C]  ... 2026-12-02 11:55:00 UTC   Stale
                                                    Not confirmed by
                                                    the latest check
```

Кожен рядок також має проєкт, байти та mtime UTC за WF-01. Порядок визначає
mtime, а не стан чи час підтвердження. За частковості без попередніх даних
відображаються лише нові перевірені рядки; за нуля таких рядків таблиці немає,
Note лишається, кількості відомі нульові з непідтвердженою повнотою. Порожній
стан WF-02 не застосовується. Якщо перевірені сесії є, але всі відібрані рядки
іншого джерела витіснено лімітом, його source status усе одно лишається видимим.

<a id="wf-05"></a>

**WF-05 — missing / error зі збереженими stale рядками.**

```text
[same heading and Toolbar]
[Note] Codex: unavailable. Could not check the source.
       Previously verified sessions are retained as stale.
2 known sessions; showing 2. Completeness unconfirmed; includes stale rows.
Claude Code: available; complete; 1 known; 0 stale
Codex: unavailable; incomplete; 1 known; 1 stale
  Attempted: 2026-12-02 12:00:00 UTC
  Last complete check: 2026-12-02 11:55:00 UTC
  Skipped files: 0; inaccessible directories: 0
[table: healthy Claude row remains Verified]
[table: Codex row retains project, bytes, modified time and full ID]
  Verified (UTC): 2026-12-02 11:55:00 UTC
  Status: Stale; source could not be checked
```

Для `missing` причина змінюється на `source missing`; збереження й часи ті самі.
Stale рядки не зникають через таймер чи повторний збій. Якщо mtime ще у вікні
0–60 секунд, поруч із `Stale` може стояти `Recently modified`, із постійним
поясненням WF-01. Повна успішна перевірка надалі замінює набір і підтверджує
видалення; часткова лише оновлює підтверджені рядки.

<a id="wf-06"></a>

**WF-06 — error / transport-stale.**

```text
[unchanged Toolbar, entered fields and focus]
[Note] Could not refresh this view. Displayed data may be stale.
       Last received result: 2026-12-02 12:00:00 UTC. [Refresh]
[previous counts, source statuses, rows and all their times unchanged]
[automatic retry follows the normal visible-tab cycle]
```

Смужка належить отриманню всього результату, а не конкретному джерелу.
Вона не встановлює серверне `stale=true` рядкам і не переписує статус джерела
на `unavailable`: останні відомі статуси залишаються під явним попередженням
про застарілість усього перегляду. Попередня підтверджена порожнеча також
зберігається як попередній результат із цим попередженням, без нового
підтвердження. Помилка нечинного перегляду не додає Note до поточного.

<a id="wf-07"></a>

**WF-07 — validation / limit та validation / source.**

```text
limit invalid (HTTP 200):
[Source: Codex v] [Limit: 50] [Show] [Refresh]
[Note] Invalid limit. Use a whole number from 1 to 1000; using 50.
[normal result for Codex with effective limit 50, including any source issues]

source invalid (HTTP 400):
[Source: Choose a source v] [Limit: 50] [Show]
[Note] Invalid source. Choose all, claude or codex.
       Automatic refresh is paused until a valid source is selected.
Found: unavailable; shown: unavailable. Completeness unconfirmed.
Claude Code: Not checked / previous status and times, unchanged
Codex: Not checked / previous status and times, unchanged
[no table; no confirmed-empty box; no automatic refresh]
```

Для невідомого джерела placeholder не підставляє `All sources`; select дає
вибрати `All sources (all)`, `Claude Code (claude)` або `Codex (codex)` і
надіслати ту саму форму. `Refresh` для нечинного вибору не показується: виправлення
йде через форму. До її надсилання сканування не починається; якщо знімків ще
немає, `Not checked` не стає підтвердженою порожнечею. За наявності знімків
їхні стани й часи показано без зміни, але сесійні рядки приховано.

Чинний ліміт 50 після помилки відображається в полі й використовується для
оновлень. Note про fallback з'являється для запиту з `invalidLimit=true`;
наступний запит із чинним `limit=50` уже не містить цієї помилки. Якщо обидва
параметри неправильні, джерело лишається нечинним незалежно від fallback ліміту,
відповідні пояснення не створюють рядків чи кількостей.

<a id="wf-08"></a>

**WF-08 — success, loading N/A та варіанти циклу оновлення.**

```text
Visible, current view:
  [previous result stays visible while the fragment is requested]
  -> accepted current result: replace counts + statuses + rows + times together
  -> full source success: WF-01 or WF-02; source stale markers cleared
  -> partial source success: WF-04; unconfirmed rows remain stale
  -> remove transport warning only after an accepted result

Hidden tab:
  [no new polling cycles; an active request may finish]
  -> return: check immediately after the active request finishes/is cancelled

No JavaScript:
  [same complete server-rendered page and native GET form]
  Automatic refresh is unavailable without JavaScript. [Refresh]

Outdated response / previous selection:
  [discard response; current rows, counts, times and focus remain unchanged]
```

Цикли видимої вкладки послідовні, пауза 2 секунди після завершення попереднього.
Форма доступна й під час запиту. Після зміни джерела/ліміту відповідь попереднього
перегляду, старішої версії або вже заміненого запуску сервера не відкочує стан.
Успішна транспортна відповідь з частковим чи недоступним джерелом прибирає
лише транспортне попередження, зберігаючи його власні Note та застарілі рядки.
Після повернення до вкладки чи доступності змін здорового джерела актуальний
перегляд має з'явитися за ≤5 секунд. Схема фіксує вимогу, без твердження про
виміряну швидкість реалізації.

#### Persistent explanations and privacy

Пояснення правила Codex і недавньої зміни з WF-01 є видимим текстом, не лише
підказкою. Рядок Codex представляє найновіший перевірений файл розмови; його
проєкт, байти й mtime походять з одного файла. Неперевірений новіший файл не
підміняє цей рядок, а дає partial. Зміна представника може змінити всі три поля.
Усі UTC-часи форматуються послідовно, без підміни місцевим часом браузера.

У кожному стані значення метаданих екрануються і лишаються інертним текстом,
включно з `title` та іншими атрибутами. Робочий шлях не є посиланням, командою
чи дією над текою. Розмови, інструкції, результати інструментів, сирі записи й
системні помилки відсутні в тексті, підказках і діагностиці. Недопустимі шляхи,
посилання й метадані дають безпечний пропуск за partial, без показу стороннього
вмісту. AC-14/16/17 та SAD §6 Detailed flow 5 мають і невидимі UI гарантії
меж читання, відсутності записів, логування й зовнішніх передач: їх перевіряють
окремо на синтетичних даних. Маніфест не засвідчує виконання security review.

#### AC coverage

| AC | States / source-ref | What the screen guarantees |
|---|---|---|
| AC-01 | default, WF-01 | Обидва клієнти Codex — одне джерело; усі поля рядка, походження шляху Claude і cwd Codex |
| AC-02 | default / partial / stale, WF-01/04/05 | Один представник Codex, пояснення узгоджених метаданих, окремі рядки різних джерел; непідтверджений рядок збережено |
| AC-03 | default / partial, WF-01/04 | Без архівних і відомих службових рядків; невідомий різновид враховано як пропуск |
| AC-04 | default, WF-01/08 | Вибір у URL, збереження під час оновлень, стани обох джерел незалежно від фільтра |
| AC-05 | default / partial, WF-01/04 | Спільний порядок перед лімітом; знайдено й показано окремо, з поясненням неповноти |
| AC-06 | validation / limit, WF-07 | Чинне ціле 1–1000 або 50; помилка з Note, відсутнє значення без Note |
| AC-07 | validation / source, WF-07 | Виправлення вибору без підстановки all, рядків, доступних кількостей та циклів |
| AC-08 | success / partial / stale, WF-08/04/05 | Узгоджене оновлення поточного вибору; видалення лише після повної перевірки |
| AC-09 | default / stale, WF-01/05/08 | Вікно 0–60 секунд без майбутнього часу, зняття на наступному оновленні; жодного твердження про роботу агента |
| AC-10 | loading N/A / success, WF-08 | Пауза прихованої вкладки, відновлення, повний ручний перегляд без JavaScript |
| AC-11 | loading N/A / success, WF-08 | Відкидання нечинних/старих відповідей без відкату рядків, кількостей, часу й фокусу |
| AC-12 | error / stale, WF-03/05 | Пояснення конкретного джерела, здорове джерело доступне; до першої перевірки немає підтвердженої порожнечі |
| AC-13 | empty / missing / error, WF-02/03/05 | Відсутність, підтверджена порожнеча та недоступність мають різні тексти й переходи |
| AC-14 | partial / stale / success, WF-04/05/08 | Перевірені й збережені рядки, окремі пропуски файлів/тек, невідомий вміст теки та неповні кількості |
| AC-15 | error / stale / transport-stale / success, WF-03/05/06/08 | Попередній результат із часом і причиною, помилка до першого успіху, незалежність і відновлення |
| AC-16 | усі; WF-01/04, Persistent explanations and privacy | Інертні значення, cwd лише текст, без дій над стороннім вмістом |
| AC-17 | усі; WF-01–WF-08, Persistent explanations and privacy | Усі видимі поверхні містять лише дозволену проєкцію; невидимі гарантії потребують окремих перевірок |

## New components

Немає — усі стани складаються з наявного інвентарю дизайн-системи та нативних
елементів Toolbar. Реєстрації нових компонентів не потрібно.

**Validation (2026-12-02).** Маніфест перечитано з диска; structural self-check:
**4/4 pass** — інвентар SCR-01 покрито повністю; є default, empty, error та явне
loading N/A; усі назви компонентів у таблиці належать інвентарю дизайн-системи;
кожен стан посилається на наявну текстову схему. Додатково перевірено покриття
**17/17 AC**, локальні посилання й огорожі схем.

`npm run verify`: перший запуск у sandbox — exit **1**, **29 tests, 25 pass,
4 fail**; окремий listen підтвердив **EPERM 127.0.0.1**. Повтор із дозволеним
локальним listen — exit **0**, **31 tests, 31 pass, 0 fail**, Node **v22.23.1**.
`preverify` зафіксував mtime 6 синтетичних журналів. Це регресійна перевірка
чинного коду перед документним комітом; нові стани codex-source, часові NFR
і security review ще не перевірені на реалізації. Код та тести цією стадією
не змінювалися, справжні домашні теки агентів не читалися.
