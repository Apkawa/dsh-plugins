# 2026-12-24_compaction-fix-own-preset — draft (verbatim input)

Запрос пользователя (дословно):

> /dumbspec
> Давай доработаем dsh-compaction-fix с учетом новых знаний
> 1) dsh --version
> 0.3.0-rc.4
> 2) npm global
> 3)
> ```
> ➜  ~ cat .dsh/profiles/web/cordis.patch.yml
> # Your patch layer for this dsh profile, applied after every bundle layer:
> # a top-level YAML array of loader patch entries (id-targeted config
> # overrides, disables, and insert lists; `!!js` expressions allowed).
> - id: ui-settings-general
>   name: "@deepseek-ai/dsh-client-ui-settings-general"
>   config:
>     welcomeNoticeVersion: 2026-09-28.1
> - id: llm-pi-ai
>   name: "@deepseek-ai/dsh-llm-pi-ai"
>   config:
>     providers:
>       urabe:
>         apiKeyEnv: URABE_API_KEY
>         api: openai-completions
>         baseURL: http://192.168.1.69:8052/v1
>         models:
>           - id: qwen4-35b-a3b-ud-iq4_xs
>             name: qwen4-35b-a3b-ud-iq4_xs
>             contextWindow: 100000
>             input:
>               - text
>               - image
>             reasoningEfforts:
>               low: low
>               medium: medium
>               high: high
> - id: agent-default-model
>   name: "@deepseek-ai/dsh-agent-default-model"
>   config:
>     provider: urabe
>     model: qwen4-35b-a3b-ud-iq4_xs
> ```
> Я думаю что скорее всего реализуем через наш пресет по аналогии. Хорошо бы еще доработать тест чтобы было видно что наш фикс дошел до триггера компакта.

## Материалы-контекст (не интерпретация запроса, указатели)

- «Новые знания» — результаты предыдущего расследования сессии:
  - root cause: runtime-reconcile строки `preset-standard` обновляет entry options,
    но пресет регистрируется/монтируется один раз при boot → running
    `compaction-basic` keeps pristine config (semantic no-op);
  - изучен `Yunado/dsh-local-qol` (клон в `.tmp/dsh-local-qol/`): собственный
    пресет-строка + свой backend + flip `agent-preset-registry.default`;
  - архивная задача исходного фикса: `.dumbspec/archive/2026-12-24_compaction-threshold-fix/`.
- Хосты: Windows desktop (dsh rc.5) и Linux (dsh 0.3.0-rc.4, npm global) — на обоих
  компакт срабатывает ~35K (pristine math), хотя observable-строка плагина fires.