# 2026-12-24_compaction-fix-own-preset: доработка dsh-compaction-fix через boot-патч

**Created:** 2026-12-24

## Changes

- 2026-12-24T20:12:00+03:00 -- v1, initial spec (draft + research: 5 секций в `research.md`; чистый механизм — boot-патч через `dsh.bundle.patch`, применяемый до монтирования сущностей; две формы фикса — A (собственный пресет + flip дефолта, путь qol) и B (boot-оверрайд строки `preset-standard`, обнаружен research'ом как более простой); наблюдаемость смонтированного сервиса через `ctx.reflect.store`-скан; совместимость механизма с 0.2.1-rc.5 подтверждена)
- 2026-12-24T20:28:00+03:00 -- v1.1, решение пользователя на review: **вариант B** (boot-оверрайд строки `preset-standard`). Open question 1 закрыта; секция «Рекомендация» заменена на «Решение». Вариант A остаётся задокументированной рассмотренной альтернативой.
- 2026-12-24T22:04:00+03:00 -- v1.2, итоги spikes S1+S2 (research.md `## spike-s1-0-2-1-roster-failure-mode`, `## spike-s2-js-merge-capability`): row-only заметка варианта B **опровергнута** — roster-строка с отсутствующим пакетом молча ломает ВЕСЬ пресет на 0.2.1-rc.5 (record.broken + проглоченная ошибка + буферизованный warn; сессии падают с `agent-preset/invalid`, boot остаётся READY); `!!js`-альтернатива закрыта — мердж невозможен (inert на compose-этапе, EntryGroup-интерполяция для `preset-standard` скипается, сырой узел валит схему AgentPreset → entry inactive); статический whole-config restatement — единственный patch-вариант; nested roster-строки не patch-addressable. Row id `preset-standard` стабилен между версиями. **Стратегия roster'а (пересечение vs per-version) — на решение пользователя** (open question 6).
- 2026-12-24T23:11:00+03:00 -- v1.3, решение пользователя на review: **стратегия roster'а (b) — пересечение** (rc.4-roster минус строка `tool-document`, 27 строк; единственный патч). Open question 6 закрыта. Принятая цена: потеря тулзы tool-document на 0.3.x-хостах. Вариант (d) (полный roster + `disabled: !!js`, нативный прецедент tool-plugin-manager) — отложен как возможный follow-up spike для возврата tool-document.
- 2026-12-24T23:27:00+03:00 -- v1.4, итоги TDD red-шага (e2e boot-лэнь переписан под mounted-config observable; red verified на полной матрице: 2 failed | 8 passed, обе версии падают ровно на новом утверждении — observable отсутствует, boot healthy). Правка spec: `thresholdTokens` НЕ входит в mounted `ResolvedConfig` (живёт на `ResolvedCompactSpec`, вычисляется per routed target на триггере через `resolveCompactSpec`) — observable вычисляет reference-threshold из смонтированных `thresholdRatio`/`headroomTokens` при фиксированном reference-окне 100K (единственный детерминированный источник на session-less boot). Риски green: store-видимость compaction-impl при session-less boot не доказана (fallback — seeding llm-stub); assertion `reconcile failed` becomes vacuous после удаления механизма — cleanup в green.
- 2026-12-25T00:33:00+03:00 -- v1.5, Stage 2 acceptance: независимый verifier — **PASS** (commit `e3f597d`): старый reconcile-механизм отсутствует в src/lib; patch-файл цел — кросс-чек против реального 0.3.0-rc.4 standard.patch.yml (top-level id diff = только tool-document, nested identical); lib/ == свежая сборка; typecheck / unit 12/12 / e2e 10/10 обе версии; observable-строка подтверждена прямым захватом на обеих версиях; shared-инфра не тронута. Shipped-отклонения (неблокирующие): store-scan стартует сразу в `apply()` без `loader.await()`-гейта (poll 30s/250ms покрывает); >1 совпадение в store → первый match (у варианта B ровно один compaction-impl). Transient 401-флейк первого e2e-прогона (0.3.0-rc.4 HTTP) не воспроизводится, не связан с фиксом. Store-видимость при session-less boot доказана empirically — llm-stub fallback не понадобился.

## Проблема

Текущий механизм (runtime-reconcile строки `preset-standard` через
`reconcileProfilePatches`) — **семантический no-op**: observable доказывает, что
опции живой loader-строки обновились, но работающий compaction-basic-сервис
держит pristine-конфиг — пресет регистрируется и монтируется один раз на boot.
Эмпирика: на обоих хостах (Linux 0.3.0-rc.4, Windows 0.3.0-rc.5) компакт срабатывает
на ~34464 токенах при окне 100K (pristine headroom 65536), а не на 80000
(headroom 8192), как задумано фиксом.

Корень (research.md, preset-shape-mechanics, факт 13): `Fiber.update` не
переустанавливает привязку конфига работающего class-инстанса; глобальный
loader-листener `internal/update` только логирует. Runtime-обновления конфига
не перемонтируют поддерево пресета. **Boot-патч — чистый механизм**: патчи
применяются к данным entry до монтирования любой сущности
(`dsh/vendor/include/src/index.ts:459`), поэтому создаваемый инстанс получает
уже пропатченный конфиг.

## Цель

1. Compaction-оверрайды (headroom 8192 / max 16384; pruner 8192/4096/1024)
   достигают **смонтированного** compaction-сервиса — порог ~80000 при окне
   100K — на обоих хостах и обеих версиях матрицы.
2. e2e-тест доказывает, что фикс дошёл до триггера: утверждает конфиг
   **смонтированного** сервиса, а не опции loader-строки.

## Хосты и факты (из draft + linux-host-wiring)

- Linux: dsh 0.3.0-rc.4 (npm global), профиль `web`, модельная линия
  `qwen4-35b-a3b-ud-iq4_xs`, `contextWindow: 100000` (provider `urabe`).
  В `~/.dsh/profiles/web/cordis.patch.yml` строки compaction-fix нет — и это
  норма: `dsh plugin add` записывает плагин в profile `package.json`
  (dependencies + `dsh.profile.bundles`), а `cordis.patch.yml` установщик не
  трогает (факты 2–5). Бандл-патчи применяются независимо от положения строки.
- Windows: dsh 0.3.0-rc.5 (desktop). rc.4 → rc.5 — только bump'ы версий
  (version-compat, факт 12).
- Правила репо: `lib/` в git (пересборка перед коммитом `src/`), TDD,
  conventional commits, без push; e2e-матрица 0.2.1-rc.5 + 0.3.0-rc.4;
  github-dep установка пакует tarball как есть (патч-файл обязан быть в `files`).

## Механизм (research-backed)

Плагин объявляет патч-файлы в `package.json` → `dsh.bundle.patch` (строка или
массив путей от корня пакета; qol-bundle-patches, факт 1). `dsh-app-boot`
читает их **на месте** при boot (не копирует): слои composing идут в порядке
бандлов, затем profile `cordis.patch.yml`, затем launcher-слои; плагинный
бандл применяется последним (факты 2, 6; version-compat, факт 6).

Семантика патча update-by-id: каждый ключ конфига заменяется **целиком**
(`target[key] = value`, deep-merge нет); при отсутствии id на момент
composition — warn + skip (preset-shape, факт 9). Следствия: (а) оверрайд
конфига строки требует полного restatement; (б) patch-слой — единственный
чистый путь доставки конфига до `register()`/монтирования.

### Вариант A — собственный пресет + flip дефолта (предложение пользователя, путь qol)

Бандл-патч делает два действия (preset-shape, факт 11 — точные ops qol):

1. root `- insert:` (без patch-level id) — новая loader-строка (row id вида
   `preset-fix`) с плагином `@deepseek-ai/dsh-agent-preset`, config.id — новый
   id пресета, полный roster (копия standard) с фиксированной компактной
   группой внутри изолированного `cordis:group`;
2. `- id: agent-preset-registry` + `config: {default: <preset-id>}` — flip
   дефолта (на 0.2.x `default` обязателен; flip всегда должен его выставлять —
   version-compat, факты 2–3).

Плюсы: standard-пресет остаётся целым (откат через Settings); точная аналогия с
qol (production-проверен путь); собственный roster независим от upstream.

Минусы:

- **Копия roster'а**: собственный пресет обязан нести полный список тул-строк,
  иначе сессии теряют тулзы. Roster'ы 0.2.1-rc.5 и 0.3.0-rc.4 расходятся на
  tool-level (modelSelectionSettings → modelSelection/modelDiscovery,
  +tool-cordis/+tool-document и т.п.; version-compat, факт 10). Один статический
  roster — либо пересечение версий (теряется выбор модели на обеих), либо
  per-version (риск на другой).
- **Flip-риск**: сломанный собственный пресет + flipped default = новые сессии
  теряют дефолтный пресет (version-compat, constraints).
- **Два compaction-импла** в store (pristine + fixed) — тест обязан
  дискриминировать (test-observability, факт 10).
- Flip не перекрывает выбор пользователя в Settings (`selectedDefault` всегда
  приоритетнее — preset-shape, ограничение 4): фикс доедет только до сессий без
  записанного выбора (для хостов пользователя выбор не записан — проверка в
  open questions).

### Вариант B — boot-оверрайд строки `preset-standard` (проще; открытие research)

Бандл-патч делает одно действие: `- id: preset-standard` + `config:` — полный
restatement конфига standard-пресета (id, name, description, order, plugins —
копия `standard.patch.yml` целевой версии) с фиксированной компактной группой.
Конфиг заменяется целиком → restatement обязан полным-полным.

Плюсы:

- **Одна patch-операция** — минимум движущихся частей, нет flip, нет новых id.
- **Нет flip-риска**: сессии продолжают использовать `standard` (уже с
  фикс-конфигом); поведение существующих/новых сессий не меняется, кроме
  компакта.
- **Один compaction-импл** в store — простое утверждение теста.
- **Мягче дрейф**: если upstream изменит standard-роster, сессии получат
  устаревший roster, но пресет продолжит работать (в варианте A сломанный
  собственный пресет станет дефолтом).
- Фикс достигает `register()` до монтирования (boot-патч применяется до
  монтирования сущностей) → смонтированный сервис получает фикс-конфиг.

Минусы:

- Статический restatement дрейфует при изменении standard-роster'а upstream
  (та же стоимость roster-обслуживания, что у A, но мягче последствия).
- Менее обратимо: чтобы вернуть pristine-поведение — удалить плагин из
  `dsh.profile.bundles` (патчи читаются на месте).
- Выбор пресета в Settings ни на что не влияет (сессии и так на `standard`) —
  для целей фикса это нейтрально.

### Решение (v1.1)

**Выбран вариант B** (boot-оверрайд строки `preset-standard`) — решение
пользователя на review 2026-12-24. Вариант A (собственный пресет + flip
дефолта) остаётся задокументированной рассмотренной альтернативой; причины
отказа — его секция минусов: flip-риск, стоимость пересечения roster'ов, два
compaction-импла в store.

## Roster и версии матрицы (общая проблема A и B)

Статический restatement/roster пишется против standard.patch.yml версии
0.3.0-rc.4 (= 0.3.0-rc.5, diff — только bump'ы версий; roster-строки — bare
specifier'ы, resolution от node_modules рантайма, bump'ы на них не влияют).
Spikes S1+S2 (research.md `## spike-s1-0-2-1-roster-failure-mode`,
`## spike-s2-js-merge-capability`) закрыли open questions 2–3:

- **Row id стабилен**: `preset-standard` существует на 0.2.1-rc.5 с тем же
  id/name (`@deepseek-ai/dsh-agent-preset`, `config.id: standard`); id-таргет
  патча доезжает (`--dump-config`).
- **Failure mode — ВЕСЬ пресет, не row-only** (S1): строка с отсутствующим
  пакетом проходит preflight (тот отвергает только compatibility-конфликты) →
  import падает → auditRows помечает «never started» → mountPreset бросает →
  registry помечает record.broken + dispose, ошибку глотает; warn буферизуется
  и отбрасывается на успешном boot → boot остаётся READY, но сессии падают с
  `agent-preset/invalid`. Заметка v1.1 «row-only слом → компактная группа
  переживёт» **опровергнута** (S1, probe: все 4 варианта загрузились чисто с
  0 warn — ровно то, что предсказывает цепочка «весь пресет + проглоченная
  ошибка»).
- **`!!js`-мердж невозможен** (S2): выражение inert на patch-compose-этапе
  (парсится в `{__jsExpr}`, `applyPatches` его не вычисляет); единственная
  точка вычисления — fiber config-resolution с bindings = cordis Context;
  `preset-standard` — EntryGroup carrier → интерполяция СКИПАЕТСЯ → выражение
  никогда не вычисляется; сырой узел валит схему AgentPreset → entry inactive
  → все сессии падают (observable: stderr-audit «1 entry did not activate»,
  но boot снова READY). Nested roster-строки (`- id: compaction-basic`) не
  patch-addressable вообще (`mount()` индексирует только top-level ids).
  **Статический whole-config restatement — единственный patch-вариант.**

**Стратегия roster'а — решено в v1.3: (b) пересечение** (решение пользователя
на review; open question 6 закрыта). Принятая цена — потеря tool-document на
0.3.x-хостах:

- **(b) Пересечение (ВЫБРАНО)**: rc.4-roster минус строка `tool-document` — единственный
  пакет rc.4-roster'а, отсутствующий на 0.2.1-rc.5 (27/28 присутствуют в обеих
  версиях; `tool-cordis` присутствует в обеих). Безопасно на обеих версиях
  матрицы и на 0.3.0-rc.5. Цена: **потеря тулзы tool-document на 0.3.x-хостах**
  (Linux 0.3.0-rc.4 пользователя + desktop 0.3.0-rc.5 — там она есть, rc.5 =
  rc.4 + bump'ы).
- **(c) Per-version (не выбран)**: сохраняет tool-document на 0.3.x; цена — чистый
  механизм не доказан: два bundle-патча применяются безусловно (второй
  сломает 0.2.1-rc.5). Возможные варианты — второй пакет с peer-gate на
  `@deepseek-ai/dsh-tool-document` (compat-гейт отвергает установку на 0.2.x,
  но дублирует фикс-константы в двух патчах) или version-conditional bundle
  (нужен доп. spike S3). Высокая стоимость/риск ради одной тулзы.

Gotcha для любого статического патча (S1): нативный `compaction-basic` в
standard.patch.yml rc.4 НЕ несёт config-блок — verbatim-копия отдаст pristine
65536; restatement обязан явно добавить `headroomTokens: 8192` /
`maxTokens: 16384` (размеры pruner'а 8192/4096/1024 уже нативные — всё равно
перечислить явно). И: сбой тихий на boot → e2e обязан утверждать, что пресет
СМОНТИРОВАН (mounted-config observable), а не «boot чистый».

## Изменения в коде плагина

- Удалить runtime-reconcile-механизм (`buildCompactionPatchList`,
  `reconcileProfilePatches`, `describeLiveCompactionState` с чтением loader'а)
  — его заменяют boot-патч + store-scan observable.
- `package.json`: добавить `dsh.bundle.patch: ["./patches/<имя>.patch.yml"]`
  (имя — на этапе design); патч-файл включить в `files` (github-dep пакует
  tarball как есть).
- Новый runtime-код: store-scan observable (scan стартует сразу в `apply()`, poll 30s/250ms — v1.5).
- Пересборка `lib/` и коммит вместе с `src/` (правило репо).

## Тест

Текущий observable читает опции loader-строки (`describeLiveCompactionState`) —
доказывает «patch-лист доехал», но не «смонтированный движок его получил»
(test-observability, факт 8). Реворк:

- **Новый observable**: на boot плагин сканирует `ctx.reflect.store` (публичный,
  precedent — собственный scan `leakedServices` в registry,
  `agent-preset-registry/src/mount.ts:69-83`) по `impl.name === 'compaction'`,
  читает `impl.value.config` (публичный `readonly config: ResolvedConfig` =
  thresholdRatio/headroomTokens/maxTokens/… — v1.4: `thresholdTokens` туда НЕ
  входит; он живёт на `ResolvedCompactSpec` и вычисляется per routed target на
  триггере через `resolveCompactSpec`) и пишет в stderr строку вида
  `compaction-fix: mounted compaction config: headroom=8192 max=16384
  threshold=80000`: headroom/max — значения из смонтированного конфига
  (прямое доказательство, что патч доехал), threshold — reference-вычисление
  `floor(min(W×ratio, W−headroom))` из смонтированных thresholdRatio/
  headroomTokens при фиксированном reference-окне W=100000 (единственный
  детерминированный источник на session-less boot; на реальном 100K-окне даёт
  те же 80000).
- **Риск store-видимости (v1.4, red-шаг)**: не доказано, что при session-less
  keyless-буте compaction-impl вообще появляется в `ctx.reflect.store`
  (injects llm/tokenMeter/sessions/sessionProjections); green проверяет
  эмпирически, fallback — seeding llm-stub в boot-лэнь. Scan обрабатывает
  >1 совпадение defensively (все impl'ы несут фикс-значения).
- **Polling**: preset-поддеревья монтируются сразу, но child-строки могут
  активироваться позже (PENDING до resolve injects — факт 9); существующий
  шаблон poll 30s/250ms подходит.
- **e2e boot-лэнь (обе версии матрицы)**: утверждать новую строку с фикс-
  значениями + существующие утверждения clean boot / no inactive entries.
- **Для варианта A дополнительно**: дискриминация двух имплов (сопоставление по
  конфиг-значениям 8192/16384 против pristine 65536).
- **Поведенческий лэнь** (реальный срабатывание компакта) — **вне объёма**:
  требует ~80K committed-токенов истории, SSE-совместимого stub-провайдера
  (существующий `startJsonServer` — только JSON), compactable span и
  доказуемый event read-back путь на матрице (test-observability, факты 11–13,
  ограничение 5).
- **TDD**: red — новое утверждение падает на текущем плагине (mounted-config
  observable не существует); green — после реворка.

## Совместимость

- Peer-range без изменений: `>=0.2.0-rc.2 <0.4.0-0` (concrete — проходит гейт
  на обеих версиях матрицы; version-compat, факт 11). Новые peers (если
  появятся — например `dsh-agent-preset-registry` для варианта A) — та же
  concrete-форма; `catalog:` и caret `^0.2.x` отвергаются.
- Механизм работает на 0.2.1-rc.5: все load-bearing швы семантически идентичны
  между тегами (agent-preset src diff пуст; семантика registry идентична,
  `default` обязателен на 0.2.x; app-boot читает `dsh.bundle.patch` идентично;
  plugin-слой применяется последним на обеих). qol v0.3.3 запускал этот механизм на 0.2.1
  в production.
- rc.4 → rc.5 (Windows-цель): только bump'ы версий.

## Вне объёма

- Параметризация констант фикса (Config-схема плагина остаётся пустой).
- Динамический headroom (отложенная задача B прошлой сессии).
- stdout/file observable для desktop.
- Поведенческий compaction-лэнь.
- Правки других плагинов репо.

## Open questions / spikes

1. ~~**Решение: вариант A vs B**~~ — закрыто в v1.1: выбран вариант B.
2. ~~Spike: presence/id строки `preset-standard` на 0.2.1-rc.5 и failure mode
   roster-строк~~ — закрыто S1: id стабилен; failure mode = whole-preset
   (research.md `## spike-s1-0-2-1-roster-failure-mode`). Осталась производная
   — open question 6 (стратегия roster'а).
3. ~~Spike: `!!js` в патч-конфиге~~ — закрыто S2: мердж невозможен,
   статический restatement — единственный patch-вариант (research.md
   `## spike-s2-js-merge-capability`).
4. Host-проверка (только для варианта A): наличие Settings-override-строки для
   `agent-preset-registry` в profile/home-патче (перекрывает bundle-flip —
   preset-shape, факт 14). В profile-патче пользователя отсутствует; home-
   патч не проверен.
5. Эмпирическое подтверждение store-scan на provisioned-рантаймах матрицы —
   покрывается red-шагом TDD e2e.
6. ~~**Решение: стратегия roster'а статического restatement**~~ — закрыто в
   v1.3: **(b) пересечение** (решение пользователя). Вариант (d) (полный
   roster + `disabled: !!js`, нативный прецедент tool-plugin-manager) —
   отложен как возможный follow-up spike для возврата tool-document.