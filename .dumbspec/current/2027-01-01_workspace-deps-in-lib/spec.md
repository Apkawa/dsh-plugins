# 2027-01-01_workspace-deps-in-lib: пакеты воркспейса в lib при установке плагина

**Created:** 2027-01-01T11:13:52+03:00

## Scope

- В scope (расширено на шаге 5): все 4 `workspace:*` зависимости в `packages/*/package.json` — установка каждого из четырёх плагинов в «другой инстанс» (профиль dsh, чей `pnpm-workspace.yaml` — `packages: ["."]`) не должна падать с `ERR_PNPM_WORKSPACE_PKG_NOT_FOUND`.
  - `packages/dsh-attach-editor` → `@apkawa/image-editor` (ошибка из драфта).
  - `packages/dsh-ghl`, `packages/dsh-model-settings`, `packages/dsh-web-search-ddgs` → `@apkawa/utils` (тот же класс проблемы, по аудиту).
- Вне scope: сетевые предупреждения из лога (`UND_ERR_DESTROYED`, апдейт pnpm); orphan `lib/log.js` в трёх utils-потребителях (нет `src/log.ts`); отсутствующий `lib/client/index.d.ts` / `lib/client.d.ts` при `dts: true`; публикация пакетов в registry (нет `repository`/`publishConfig` ни у одного; `image-editor` — `private: true`); сами `packages/image-editor`/`packages/utils` как цели (их `lib/` уже tracked).

## Approach

- Диагноз из research.md: проблема — только манифест. Установка — голый `pnpm add` в profile (CLI passthrough, без `prepare`/билда), поэтому `lib/` должен быть готовым и самодостаточным. `workspace:*` выживает дословно в упакованном манифесте, а в profile-воркспейсе нет члена с таким именем.
- Два разных случая:
  1. **attach-editor**: `@apkawa/image-editor` уже инлайнится tsdown (`noExternal`) в `lib/client/index.js` (116 KB, единственная import-точка — `src/client/AttachEditorPane.tsx:14`, host `lib/index.js` его не импортирует). Зависимость нужна только на этапе сборки/типчека. → Убрать `workspace:*` из `dependencies`: перенести в `devDependencies` (разрешение внутри репо сохраняется, в profile `devDependencies` git-зависимости не ставятся — и не нужны, `lib/` уже собран). Сборка и `lib/` не меняются.
  2. **utils-потребители** (ghl, model-settings, web-search-ddgs): `@apkawa/utils` импортируется только из host-`src/` (`import { Log }`), host собирается plain `tsc`, который сохраняет голый specifier — `lib/*.js` реально требуют `@apkawa/utils` в runtime. → Инлайн вендором (решение Stage 1): скопировать `packages/utils/src/log.ts` (971 B, ноль импортов) в `src/log.ts` каждого потребителя, заменить 10 import-сайтов на `import { Log } from './log.ts'` (emit — `./log.js`, один registry на пакет), удалить `@apkawa/utils` из `dependencies` совсем. `packages/utils` остаётся каноническим источником + домом тестов (не удаляется в этой задаче). Альтернативы отклонены: tsdown для host (A) — новый конфиг/риски `unbundle`/`hash`/`dts`, у ddgs нет tsdown; post-build скрипт (C) — лишний ordered шаг при нетронутом `src/` не нужен.
- Проверка (общий критерий): установка каждого плагина в изолированный тестовый profile/воркспейс без `packages/*` проходит без `ERR_PNPM_WORKSPACE_PKG_NOT_FOUND`, `lib/` не содержит голых `require`/`import` на `@apkawa/*`, плагин активируется (boot smoke, как в существующих e2e-лейнах).

## Constraints

- `lib/` компилируется и коммитится в git (root AGENTS.md): git-зависимости пакуются как есть, без `prepare`, без установки `devDependencies`.
- `image-editor`: dependency-free standalone, `lib/` tracked (33 файла), `dist/` ignored; его `lib/*.js` — то, что инлайнит tsdown attach-editor.
- `utils`: `@apkawa/utils@0.1.0`, единственного экспорта `Log` (`src/log.ts`, 971 B), без `dependencies`; `lib/` tracked.
- Сборка: `tsc -p tsconfig.json` (host) + `tsdown` (client, `noExternal` для не-platform id) у ghl/model-settings/attach-editor; у web-search-ddgs только `tsc`, client-half нет.
- Frozen pnpm installs only; `pnpm typecheck` из каталога пакета, не `tsc` напрямую; TDD: тест до реализации.
- Не менять `pnpm-workspace.yaml` profile-шаблона в dsh (это dsh, не наш репо) — фикс локальный.

## Open questions

- Механизм инлайна `@apkawa/utils` — решён в Stage 1: вендор `src/log.ts` (B), см. Approach. Открыто только: после вендора в трёх пакетах `packages/utils` остаётся без потребителей — оставить как канонический источник/тесты (решено: оставить; удаление — отдельная задача).
- Как `@apkawa/dsh-attach-editor@0.1.0` устанавливался в другом инстансе (registry vs `github:#path:`) — не воспроизведено; если registry, механизм тот же (манифест с `workspace:*`), но надо подтвердить, что фикс не зависит от канала.
- Версии: patch bump (0.1.0 → 0.1.1, у model-settings 0.1.1 → 0.1.2) для каждого изменённого плагина — решено на шаге 8.

## Changes

- 2027-01-01T11:13:52+03:00 -- v1, initial spec (draft + research)
- 2027-01-01T11:17:01+03:00 -- user decided: mechanism for @apkawa/utils inlining goes to a deep-research stage in the plan (compare tsdown host vs vendoring Log); patch version bump for each changed plugin
- 2027-01-01T11:23:10+03:00 -- Stage 1 decision: vendor `packages/utils/src/log.ts` into each consumer's `src/log.ts` (option B); tsdown host (A) and post-build script (C) rejected; `packages/utils` stays as canonical source + test home
- 2027-01-01T11:50:48+03:00 -- user follow-up: vendoring (hand copies of `log.ts` in three packages) is not liked — shared logic must live in exactly one place. Stage 7 rework: host via tsdown (option A1) — `src/` imports `@apkawa/utils` again from the single source `packages/utils/src/log.ts`, host bundle inlines it once; vendored `src/log.ts` copies removed
- 2027-01-01T11:54:59+03:00 -- Stage 7 trial (ddgs) decision: separate `tsdown.host.config.ts` (single entry `src/index.ts`, `format: esm`, `platform: node`, `deps.alwaysBundle: ['@apkawa/utils']`, `neverBundle: schemastery + node:*`, `clean: false`, `hash: false`) + declaration-only `tsc -p tsconfig.json --emitDeclarationOnly` for `.d.ts` (`dts: true` rejected — emits bogus `lib/index.ts`); build = `tsdown --config tsdown.host.config.ts && tsc -p tsconfig.json --emitDeclarationOnly`; stale multi-file host `lib/*.js` removed once (clean:false keeps them)
