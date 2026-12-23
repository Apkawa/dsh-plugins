# dsh-plugins

Plugins for [@deepseek-harness/dsh](https://github.com/deepseek-ai/deepseek-harness).
Each plugin lives under `packages/<name>/` and has its own README.

## Plugins

| Package | What it does |
|---------|--------------|
| [`dsh-attach-editor`](./packages/dsh-attach-editor/) | Annotate session attachment images before send: composer attachment rail + an "Annotate image" sidebar tab; save replaces the attachment. Built on the standalone [`image-editor`](./packages/image-editor/). |
| [`dsh-ghl`](./packages/dsh-ghl/) | Read-only GitHub issues: the host serves the repo's issues over the `/ghl` RPC channel, the client shows them in an "Issues" right-sidebar tab. |
| [`dsh-global-queue`](./packages/dsh-global-queue/) | Global prompt queue: queued prompts run one at a time and start as soon as the model is free across all workspaces and sessions; persisted under `$DSH_HOME`. |
| [`dsh-model-settings`](./packages/dsh-model-settings/) | Per-model reasoning effort, context window, and vision input management for llama.cpp models. |
| [`dsh-web-search-ddgs`](./packages/dsh-web-search-ddgs/) | Keyless `web_search` provider on [ddgs](https://github.com/deedy5/ddgs), run from a managed uv venv. |

The repo also carries two support packages: [`image-editor`](./packages/image-editor/)
(standalone canvas annotation editor, no dsh/React deps) and [`utils`](./packages/utils/)
(shared utilities for the plugins).

## Install

Each plugin is installed as a profile layer via `dsh plugin add`. See the individual
README for the exact command. General form:

```
dsh plugin --profile web add github:apkawa/dsh-plugins#path:/packages/<name>
```