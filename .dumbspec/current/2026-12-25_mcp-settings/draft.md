# 2026-12-25_mcp-settings — черновик (сырой ввод)

добавляется новый плагин `dsh-mcp-settings`

В общем нужна функциональность добавлять mсp и включать\выключать в разрезе воркспейса.

Для начала надо поискать существующий интерфейс.

При реализации желательно реиспользовать существующие стили и виджеты dsh

1)
в настройках появляется страница `MСP Servers`, по аналогии с  Model Settings, где добавляем урл к серверу

Интерфейс предоставляет удобный способ добавить глобальные mcp сервера

Поля в форме, набор полей переключается в зависимости от транспорта, например


```yaml
-   serverName: github # задаем имя
    enabled: true|false
    transport: stdio # селект между stdio и streamable-http
    command: npx
    args: ['-y', '@modelcontextprotocol/server-github'] # тут надо подумать как удобнее передавать аргументы в форму

-  serverName: web
    enabled: false
    transport: streamable-http
    url: http://localhost:3000/mcp
```


env и хидеры пока не делаем, mcp без авторизации, потом допилим

mcp сохраняются в профиле cordis.path.yaml (там же где и сохраняются настройки подключения к моделям)
```yaml
- insert:
  - id: mcp-github
    name: '@deepseek-ai/dsh-mcp-client'
    config:
      serverName: github
      transport: stdio
      command: npx
      args: ['-y', '@modelcontextprotocol/server-github']

  - id: mcp-web
    name: '@deepseek-ai/dsh-mcp-client'
    config:
      serverName: web
      transport: streamable-http
      url: http://localhost:3000/mcp
      headers:
        Authorization: !!js '`Bearer ${process.env.MCP_TOKEN}`'
```

2) В правом сайдбаре появляется вкладка mcp со списком mcp серверов, где можем включать и выключать уже в разрезе воркспейса (надо еще изучить как это будет работать, ну или в крайнем случае это будет глобальный переключатель), например

- github   [checkbox]
- web [checkbox]

Чекбоксы такие же как в настройках, типа переключателей

## Refs

- https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/mcp/mcp-client/README.md
- https://deepseekdsh.com/deepseek-harness-mcp

## Corrections

- 2026-12-25: в ТЗ ошибка — файл называется `cordis.patch.yml` (не `cordis.path.yaml`). Все упоминания `cordis.path.yaml` ниже читать как `cordis.patch.yml`.