# 2026-12-25_mcp-settings: плагин `dsh-mcp-settings`

**Created:** 2026-12-25T17:04:45+03:00

## Scope

Новый плагин `packages/dsh-mcp-settings` (Cordis, host + client половины) для управления MCP-серверами:

1. **Страница настроек `MCP Servers`** (слот `settings.section`, по аналогии с Model settings):
   - список серверов + добавление/редактирование/удаление;
   - селект транспорта `stdio` / `streamable-http`; набор полей формы зависит от транспорта:
     - `stdio`: `serverName`, `command`, `args`;
     - `streamable-http`: `serverName`, `url`;
   - чекбокс `enabled` у каждого сервера;
   - env и headers — вне scope (MCP без авторизации), добавим позже.
2. **Сохранение в профиле `cordis.patch.yml`**: строки `insert:`, id вида `mcp-<serverName>`; вкл/выкл — через row-level `disabled` (у mcp-client/manager-строк нет config-level `enabled`; `enabled: false` ↔ `disabled: true`).
   - **Версионно-зависимое имя модуля строки**: на 0.3.x — `@deepseek-ai/dsh-mcp-manager/server` (такие строки видит и редактирует встроенный Connectors UI; id-конвенция `mcp-server-<name>` у него, наша — `mcp-<serverName>`); на 0.2.1 — `@deepseek-ai/dsh-mcp-client` (единственный вариант; mcp-manager отсутствует).
3. **Вкладка `MCP` в правом сайдбаре**: список серверов с переключателями (те же виджеты, что в настройках). Переключение — **глобальное** (per-workspace в dsh не поддерживается; это fallback из черновика).
4. **Совместимость со встроенным Connectors UI (0.3.x)**: экспериментальный бандл `@deepseek-ai/dsh-client-ui-connectors` (выключен по умолчанию, на 0.2.1 отсутствует) перечисляет только manager-строки; наши серверы на 0.3.x пишутся manager-строками → видны в его вкладке Connectors и управляются mcp-manager. Наш UI работает на обеих версиях и не дублируется принудительно.
5. **RPC**: host-половина монтирует свой prefix route `/mcp-settings` на webServer (обход сломанного host rpc на обеих версиях матрицы), carrier-формат `{ok,value}|{ok:false,error}`.

## Approach (решения из research)

- **Персистентность — два пути с feature-detection**: на 0.3.x (`configEditor.insert/editRow/remove/configuration().inserted` доступны) — пишем строки через configEditor (атомарно, с lock, примечание: редактор требует, чтобы записанная строка стала active — наши строки такие); на 0.2.1 — fallback: прямая атомарная запись profile patch (e2e-прецедент `writeSettings()`), путь файла из `configEditor.documentPath`, host config watcher рекостит live. Своя atomic-write хелпер-функция повторяет стратегию dsh: tmp + rename с Windows-ретраями (`EACCES/EBUSY/EPERM`, до 8 попыток, backoff 20→200ms), mode 0o600 — без новой зависимости (голый одиночный rename — то, что падает на Windows под транзитной interference).
- **Совместимость с Connectors UI**: на 0.3.x наши серверы = manager-строки (`@deepseek-ai/dsh-mcp-manager/server`) → видны во встроенном Connectors UI и управляются mcp-manager; фича-детект через наличие mcpManager/configEditor-возможностей на host. На 0.2.1 — plain client-строки (единственный вариант). «Не увидел insert» объясняется: на 0.3.x plain client-строки невидимы Connectors-вкладке (фильтр только по manager-строкам), хотя инструменты работают; плюс возможны restart-требование (headless/sdk без HMR) и non-resolvable модуль (warn + row inactive).
- **`args` в форме**: textarea, по одному аргументу на строку (KISS; альтернатива — чипсы, отложена).
- **Виджеты**: CSS Modules + нативные контролы в стиле dsh-model-settings (checkbox через `accent-color: var(--dsw-alias-brand-primary)`, токены `--dsw-alias-*`, секция max-width 720px); транспорт — нативный `<select>`. В ui-primitives есть Switch/SegmentedControl, но прецедент репо — нативные контролы; берём нативные.
- **Сайдбар-вкладка**: паттерн dsh-ghl/global-queue (`sidebarRightTabs.register` + `slots.inject('sidebar.right.pane.tab')`, guide-запись для Start-page капсулы).
- **Матрица версий**: 0.2.1-rc.5 + 0.3.0-rc.4; peers конкретные диапазоны `>=0.2.0-rc.2 <0.4.0-0`; как peer не зависим от `dsh-mcp-manager` (runtime feature-detection: строки manager-типа пишем только если mcpManager/configEditor-возможности присутствуют — на 0.3.x web).

## Constraints

- mcp-client: одна строка = один сервер; `serverName` `/^[A-Za-z0-9_-]{1,32}$/`, уникален; имена инструментов закреплены как `mcp__<serverName>__<raw>` (переименование ломает историю/permissions).
- Включённость сервера = наличие строки / row `disabled` (нет config-level `enabled`).
- Правка конфига в patch — полная замена, не merge; пустой patch-файл валит boot.
- Live-перечит patch требует HMR; иначе рестарт; сохранение Config Editor применяется сразу.
- stdio env скрабится (`/KEY|PASSWORD|SECRET|TOKEN/i`, `DSH_*`); настроенный env мержится сверху.
- Client-бандл: value-import только PLATFORM_MODULES; CSS Modules через `dsh-css-inline`; новых runtime deps нет.
- Frozen pnpm installs; `lib/` коммитится вместе с `src/`; compat-gate: concrete peer ranges (без `catalog:`).
- Строки требуют резолвимости модуля (CLI поставляет `@deepseek-ai/dsh-mcp-client` для patch-слоёв; в profile без него — import failure → warn + row inactive).
- Windows: dsh atomic-write уже несёт EPERM/EACCES/EBUSY-ретраи (включены в 0.2.1-rc.5); user-visible EPERM = исчерпанный retry-окно (AV/Defender, sync-папки, удерживающий процесс) или runtime до фикса → наш fallback-путь повторяет retry-стратегию и не падает на голом rename.
- Connectors UI (0.3.x): optional-бандл, выключен по умолчанию, отсутствует на 0.2.1; перечисляет только manager-строки; его запись через configEditor требует active-строки; `remove()` отказывает не-inserted строкам.
- Home patch outranks profile patch; полная замена конфига строки (не deep-merge); editor-save применяется сразу, ручные правки — при HMR (web) или рестарте.

## Open questions

Нет — все вопросы research закрыты решениями выше (args → textarea; toggle → глобальный; персистентность → configEditor на 0.3.x + atomic-write fallback на 0.2.1; connectors → manager-строки на 0.3.x).

## Changes

- 2026-12-25T17:04:45+03:00 -- v1, начальная спека (draft + research); исправлено имя файла `cordis.patch.yml` (в draft было `cordis.path.yaml`)
- 2026-12-25T17:35:09+03:00 -- v1.1: добавлена совместимость со встроенным Connectors UI (0.3.x) — версионно-зависимое имя строки (manager/server на 0.3.x, mcp-client на 0.2.1); персистентность: configEditor на 0.3.x + atomic-write fallback с Windows-ретраями на 0.2.1; зафиксированы объяснения «insert не увидел» и Windows EPERM