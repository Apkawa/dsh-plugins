# 2026-12-24_compaction-fix-own-preset: план реализации (доработка dsh-compaction-fix через boot-патч, вариант B)

Spec — [spec.md](./spec.md); research — [research.md](./research.md).

**Формат:** каждая стадия = TDD (red test → green implementation → refactor) + коммит в конце.
Этот файл — **живой прогресс-журнал**: статусы обновляются по ходу работы.

Легенда: `[ ]` не начато · `[~]` в процессе · `[x]` готово.

Заметки:

- Тег задачи (`own-preset`) предшествует решению на review; выбранный подход —
  вариант B: boot-оверрайд строки `preset-standard` через `dsh.bundle.patch` (spec v1.1).
- e2e-прогоны: изолированный `DSH_HOME` под `.tmp/dsh-e2e-*`, provisioned-рантаймы
  под `.tmp/dsh-versions/<v>`; реальный `~/.dsh` не трогать. Матрица:
  `0.2.1-rc.5` + `0.3.0-rc.4`.

---

## Stage 0 — Research + spec + plan
- [x] Research R1–R5: qol-bundle-patches, linux-host-wiring, preset-shape-mechanics, test-observability, version-compat (5 секций в research.md)
- [x] spec.md v1 написана; решение пользователя на review — **вариант B** (Changes v1.1)
- [x] plan.md написан

**Критерий:** draft/spec/research/plan существуют в директории задачи; research покрывает все 5 пунктов; spec v1 имеет `Created` + `Changes`; решение зафиксировано.
**Коммит:** `docs: spec and plan for compaction-fix rework via boot patch`

## Stage 1 — Spikes (закрытие open questions 2–3)
- [x] Spike S1 (0.2.1-rc.5 roster): существует ли строка `preset-standard` с тем же id на 0.2.1-rc.5 и каков failure mode, когда restated-roster ссылается на пакеты, отсутствующие в этой версии (слом whole-preset vs row-only)? → решение стратегии roster'а для матрицы (статический 0.3-restatement / roster-пересечение / per-version); findings дописываются в research.md
- [x] Spike S2 (`!!js`): могут ли выражения в патч-конфиге читать/мерджить существующий конфиг целевой entry? Если да — динамический частичный оверрайд вместо статического restatement (снимает дрейф); findings дописываются в research.md; при смене подхода — правка spec + Changes-запись
- [x] Acceptance run: оба spike отчитаны с evidence (команды + вывод); open questions 2–3 spec закрыты

**Критерий:** стратегия roster'а и стиль restatement (статический vs `!!js`-мердж) определены с evidence.
**Коммит:** N/A (только research; сворачивается в коммит Stage 2 или отдельный `docs` при правке spec)

## Stage 2 — TDD: mounted-config observable (red → green)
- [x] Red: переписать утверждение e2e boot-лэнь (`packages/dsh-compaction-fix/tests/e2e/server/boot.test.ts` — фактический путь под `server/`) — вместо loader-based observable утверждать строку `compaction-fix: mounted compaction config: headroom=8192 max=16384 threshold=80000` (poll 30s/250ms); сохранены утверждения clean boot / no inactive entries; red verified на полной матрице: 2 failed | 8 passed, обе версии падают ровно на новом утверждении (observable отсутствует; boot healthy, exit 0)
- [x] Delivery: `packages/dsh-compaction-fix/patches/preset-standard.patch.yml` — полный restatement конфига standard-пресета (источник: `standard.patch.yml` 0.3.0-rc.4 + итоги S1/S2) с фиксированной компактной группой (headroom 8192 / max 16384) и pruner (8192/4096/1024); `package.json`: `dsh.bundle.patch` + патч-файл в `files`; peer-range без изменений — whole-config restatement `preset-standard`, intersection-roster (23 top-level + 9 nested строк, `tool-document` отсутствует; 4 `!!js`-узла verbatim), явный `config: {headroomTokens: 8192, maxTokens: 16384}` у compaction-basic
- [x] Observable: переработка `src/index.ts` — удалить runtime-reconcile-механизм (`buildCompactionPatchList` / `reconcileProfilePatches` / `describeLiveCompactionState`), добавить store-scan observable (после `loader.await()` poll `ctx.reflect.store` → `impl.name === 'compaction'` → `impl.value.config` → stderr-строка); unit-тесты на экспортируемую логику форматирования — reconcile удалён целиком; store-scan (250ms interval, 30s deadline, realm-global `ctx.reflect.store`); reference-threshold `floor(min(W×ratio, W−headroom))`, W=100000; stderr-строка с MOUNTED-значениями + NOT FOUND failure-строка; unit 12/12
- [x] Build gate: `pnpm build` (lib/ в git) + `pnpm typecheck` + `pnpm test` в директории пакета — всё exit 0; lib/ пересобран и закоммичен вместе с src/
- [x] Matrix green: прогон e2e boot-лэнь на полной матрице (0.2.1-rc.5 + 0.3.0-rc.4) — новое утверждение проходит, clean boot / no inactive entries сохранены — `pnpm test:e2e` 10/10 (5×2); MOUNTED_CONFIG_LINE `headroom=8192 max=16384 threshold=80000` присутствует на обеих версиях; plain store-scan достаточен (llm-stub fallback не понадобился — compaction-impl монтируется при session-less boot); коммит `e3f597d`
- [x] Refactor/cleanup + acceptance run: независимый verifier — green на обеих версиях матрицы, старого observable в коде не осталось — verifier **PASS** (e3f597d): старого reconcile нет в src/lib (grep exit 1); patch-файл цел — кросс-чек diff против реального 0.3.0-rc.4 standard.patch.yml: top-level id diff = только удалённый tool-document, nested identical; lib/ == свежая сборка (git diff пуст); typecheck exit 0 / unit 12/12 / e2e 10/10 обе версии; observable-строка `headroom=8192 max=16384 threshold=80000` подтверждена прямым захватом на обеих версиях; shared-инфра (tests-helpers/) не тронута; transient 401-флейк первого прогона (0.3.0-rc.4 HTTP) не воспроизводится, не связан с фиксом

**Критерий:** mounted-config утверждение проходит на обеих версиях матрицы; lib/ пересобран; typecheck/test green.
**Коммит:** `fix(compaction-fix): deliver overrides via boot patch before preset mount`

## Stage 3 — Docs + верификация
- [x] Обновить `packages/dsh-compaction-fix/AGENTS.md` (механизм: boot-патч через `dsh.bundle.patch`, store-scan observable; runtime-reconcile удалён) + README (если есть) — AGENTS.md переписан (секция Mechanism: boot-патч применяется при profile load до монтирования сущностей; whole-config restatement — id-targeted update без deep merge, nested-строки не patch-addressable; reconcile = Fiber.update semantic no-op; intersection-roster rc.4 − tool-document, 23 top-level + 9 nested, 4 `!!js` verbatim; явный compaction-basic конфиг — нативная строка его не несёт; observable 250ms/30s + 100K-reference threshold; тесты 12 unit / 10 e2e); README — два устаревших «no-save reconcile seam» заменены на boot-патч формулировки; root AGENTS.md (строка 25) точна — не редактировалась; коммит `c93bc7d`
- [x] Полные quality checks: `pnpm typecheck`, `pnpm test`, e2e-матрица — typecheck exit 0; unit 12/12; e2e 10/10 (0.2.1-rc.5 + 0.3.0-rc.4), без flake-перезапусков; lib/-дрейфа нет (docs-only)
- [x] Ручной smoke: `pnpm e2e:live` на 0.3.0-rc.4 — boot + observable-строка присутствует — CLI `e2e:live` буферизует stdout/stderr ребёнка без эха, поэтому smoke выполнен scratch-скриптом (`.tmp/live-smoke.ts`) над тем же shared-ядром (launchDsh/stopDsh, путь scripts/e2e-live.ts): реальный throwaway 0.3.0-rc.4 host (порт 3081, изолированный `.tmp/dsh-e2e-*` дом), захвачена ровно строка `compaction-fix: mounted compaction config: headroom=8192 max=16384 threshold=80000`, clean stop (exit 0, temp root удалён, сиротских процессов нет)
- [x] Acceptance run: все проверки green; доки соответствуют механизму — пакетный AGENTS.md / README / header-комментарий boot.test.ts описывают shipped-механизм (boot-патч + mounted-config observable); git diff boot.test.ts — comment-only, ноль изменений логики/ассерций; коммит `c93bc7d` (3 файла)

**Критерий:** все quality checks зелёные; smoke `e2e:live` подтверждает observable.
**Коммит:** `docs(compaction-fix): document boot-patch mechanism`

## Stage 4 — Завершение
- [x] Отчёт о готовом состоянии пользователю; запрос подтверждения архивации (без подтверждения не архивировать) — отчёт + запрос отправлены 2026-12-25; пользователь выбрал «пока оставить в current/» — архивация отложена по его решению, задача остаётся активной (вернуться к переносу в `archive/` по запросу)