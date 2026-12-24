# draft.md — 2026-12-24_compaction-threshold-fix

## Сырой ввод (verbatim)

Исправление ошибки с расчетом порогового значения компакта

Суть проблемы - dsh почему то рассчитывает пороговое значение компакта исходя из контекста в 1М, а мы используем 100К контекста и без правок сорцов компакт происходит на 30к контекста (около 30% заполнения) что все ломает.

Я сейчас пока боюсь обновлять dsh до 0.3.0-rc.4

Задача 
1) исследовать текущую версию 0.2.1 и 0.3.0
2) при необходимости реализовать решение в виде плагина dsh-compaction


На данный момент приходится править в сорцах

`~/.nvm/versions/node/v24.19.0/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-web-app/presets/standard.patch.yml`
```
          - id: compaction
            name: cordis:group
            group: true
            isolate:
              compaction: true
              toolResultPruner: true
            config:
              - id: compaction-basic
                name: '@deepseek-ai/dsh-compaction-basic'
                config:
                  headroomTokens: 8192
                  maxTokens: 16384
              - id: command-compact
                name: '@deepseek-ai/dsh-command-compact'
              - id: tool-result-pruner
                name: '@deepseek-ai/dsh-compaction-tool-result-pruner'
                config:
                  thresholdChars: 8192
                  headChars: 4096
                  tailChars: 1024
```
добавляю или изменяю часть которая
```
              - id: compaction-basic
                name: '@deepseek-ai/dsh-compaction-basic'
                config:
                  headroomTokens: 8192
                  maxTokens: 16384 
```
причем вроде как если править в пользовательском профиле (где сохраняются настройки моделей и прочего) - то эти значения не подхватываются (на момент 0.2.1, может уже исправили, но я еще не проверял)

# refs

Более детальная информация по ссылкам

* https://github.com/deepseek-ai/deepseek-harness/discussions/8088
* https://github.com/deepseek-ai/deepseek-harness/discussions/8079