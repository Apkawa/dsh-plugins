# 2026-12-23_dsh-0.3.0-rc4-plugins: поддержка dsh 0.3.0-rc.4

**Created:** 2026-12-23T21:33:01+03:00

## Scope

**В scope:**

- Привести матрицу e2e-версий к `['0.2.1-rc.5', '0.3.0-rc.4']`: добавить `0.3.0-rc.4` (npm dist-tag `latest`), **убрать `0.2.0-rc.2`** (решение пользователя) — `E2E_DSH_VERSIONS` в `tests-helpers/e2e/dsh.ts`.
- Расширить peerDependencies у **dsh-model-settings** и **dsh-ghl** (по 4 peer'а `@deepseek-ai/dsh-*` каждый): проверено semver'ом, `^0.2.0-rc.2` НЕ покрывает `0.3.0-rc.4` (caret на 0.x останавливается на `<0.3.0`) — gate dsh отклонит такие плагины на рантайме 0.3.0.
- Расширить обычную зависимость `@deepseek-ai/dsh-home-paths ^0.2.0-rc.2` в **dsh-global-queue** и **dsh-attach-editor** тем же range'ом, что и peers (решение пользователя).
- Расширить четыре записи `@deepseek-ai/dsh-*` в pnpm catalog (сейчас все `^0.2.0-rc.2`) тем же range'ом — сейчас они пинят dev-time типы к 0.2.x.
- Прогнать все lanes матрицы на 0.3.0-rc.4 (boot → RPC → playwright acceptance) и починить найденный дрейф (CUA-уведомление, attachment-rail у attach-editor, console-clean).
- Актуализировать документацию: root `AGENTS.md` (секция E2E), комментарии версионных воркэраундов в исходниках, default `--version` в `scripts/e2e-live.ts` (по решению).

**Вне scope:**

- dsh 0.3.0-rc.5 / 0.4.0-alpha.1 (если пользователь явно не попросит).
- Починка rpc-host/webServer-бага на стороне dsh (upstream-вопрос; воркэраунд у плагинов уже есть).
- Обновление глобальной установки dsh в окружении пользователя (там 0.2.1-rc.5).
- Миграция на cordis ~4.2.1 / schemastery ~3.20.1 по всему workspace (не gate-чекается; только если возникнут проблемы резолва).

## Approach

1. **Node engines (решение пользователя)**: пользователь сам обновляет node через nvm до ≥24.22.3 (dsh 0.3.0-* объявляет `engines.node ^24.22.3 || >=26.13.1`; локальный v24.19.0). E2E-часть начинаем только после его подтверждения. Изменения манифестов/catalog/матрицы от node не зависят — можно вносить сразу.
2. **Расширение range'ов**: в манифестах и catalog — один range, покрывающий обе версии матрицы: `>=0.2.0-rc.2 <0.4.0-0` (проверено против gate: `semver.satisfies(runtime, range, { includePrerelease: true })` — удовлетворяет и `0.2.1-rc.5`, и `0.3.0-rc.4`). Тем же range'ом — peers у model-settings/ghl, dep `dsh-home-paths` у global-queue/attach-editor и четыре записи catalog.
3. **Матрица**: `E2E_DSH_VERSIONS` → `['0.2.1-rc.5', '0.3.0-rc.4']` (0.2.0-rc.2 убрана по решению пользователя).Базовая версия (default у `launchDsh`/`resolveDshBinary`, default `--version` в `scripts/e2e-live.ts`) — по образцу AGENTS.md переносится на последнюю валидированную `0.3.0-rc.4` после её успешного прогона.
4. **Прогон lanes и фикс дрейфа**: сначала boot-смоуки (самые дешёвые), потом RPC-лейны, потом playwright acceptance (риск: attachment-rail у dsh-attach-editor, CUA first-use notice, console-clean в `live.ts`).
5. **Документация**: обновить root AGENTS.md и комментарии по итогам.

## Constraints

- Frozen pnpm installs; исключение — автопровижинг throwaway-проектов под `.tmp/dsh-versions/<version>`.
- Никогда `playwright install` (shared chromium 1234 уже закэширован); изолированный `DSH_HOME` только, не реальный `~/.dsh`.
- Temp — в `.tmp/`, кэши — в `.cache/`.
- Plugin gate dsh (код байт-идентичен в 0.2.1-rc.5 и 0.3.0-rc.4): `engines.dsh` ИЛИ peer'ы `@deepseek-ai/dsh*` через `semver.satisfies(runtime, range, { includePrerelease: true })`; `catalog:` — невалидный range.
- Проверено: `^0.2.0-rc.2` ⊭ `0.3.0-rc.4`; `>=0.2.0 <0.4.0` ⊨ `0.3.0-rc.4`.
- rpc-host/webServer-баг в 0.3.0 НЕ починен — плагины продолжают монтировать собственные prefix-routes (`/model-settings`, `/global-queue`, `/ghl`).
- Node engines 0.3.0: `^24.22.3 || >=26.13.1`; локальный v24.19.0.
- 0.3.0-субпакеты пилят `dsh-scope`/`dsh-brand`/`dsh-session` exact и ждут cordis `~4.2.1` / schemastery `~3.20.1` (catalog: `^4.0.1` / `^3.18.1`) — не gate-чекается, возможны unmet-peer warnings.
- **Стоп-условие пользователя**: если поддерживать старые версии сложно — остановиться и согласовать. По ресёрчу: старые 0.2.x lanes поддерживаемы как есть, жёстких ломбок не найдено; трение в обратную сторону (нужно расширять наши range'ы).

## Open questions

Решения пользователя от 2026-12-23:

1. **Node** — РЕШЕНО: пользователь сам обновляет node через nvm; ждём его подтверждения перед e2e-частью.
2. **Политика матрицы** — РЕШЕНО: убрать `0.2.0-rc.2`, матрица = `['0.2.1-rc.5', '0.3.0-rc.4']`.
3. **Целевая версия** — РЕШЕНО: `0.3.0-rc.4` (latest). rc.5/0.4.0-alpha — вне scope.
4. **`dsh-home-paths` dep** — РЕШЕНО: расширять вместе с peers и catalog одним range'ом.

Остались runtime-пункты (решаются прогоном, не ресёрчем):

5. Поведение rpc-host-воркэраунда (prefix-routes) на 0.3.0-rc.4.
6. Влияние CUA first-use notice на keyless boot / console-clean (`live.ts`).
7. Дрейф attachment-rail у dsh-attach-editor (playwright acceptance).

## Changes

- 2026-12-23T21:33:01+03:00 -- v1, первая полная спека (draft + research)
- 2026-12-23T21:38:33+03:00 -- решения пользователя: матрица `['0.2.1-rc.5', '0.3.0-rc.4']` (убрать 0.2.0-rc.2); цель — 0.3.0-rc.4; `dsh-home-paths` и catalog расширять одним range'ом с peers; node пользователь обновляет сам через nvm, e2e-часть — после его подтверждения