import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Log } from '@apkawa/utils';
const logger = new Log('web-search-ddgs');
export const PROVIDER_ID = 'ddgs';
export const DEFAULT_BACKEND = 'duckduckgo';
export const DEFAULT_MAX_RESULTS = 8;
export const DEFAULT_TIMEOUT_MS = 30000;
/**
 * A ddgs-backed `WebSearchProvider`. Searches are serialized through an
 * internal queue: the tool fires up to four queries concurrently, and rapid
 * bursts trip the active backend's rate limits (see research notes).
 */
export class DdgsSearchProvider {
    options;
    id = PROVIDER_ID;
    queue = Promise.resolve();
    constructor(options) {
        this.options = options;
    }
    /** Cheap local check, no network: the venv exists, or uv can provision it. */
    available() {
        const venvReady = existsSync(join(this.options.venvDir, 'bin', 'python'));
        const uvOnPath = !venvReady && onPath('uv');
        logger.log('available:', venvReady || uvOnPath, venvReady ? '(venv ready)' : uvOnPath ? '(uv on PATH)' : '(no venv, no uv)');
        return venvReady || uvOnPath;
    }
    search(request, signal) {
        const params = {
            query: request.query,
            backend: this.options.backend,
            maxResults: request.maxResults ?? this.options.maxResults,
            signal,
        };
        logger.log('search:', params.query, 'backend:', params.backend, 'maxResults:', params.maxResults);
        const task = this.queue.then(() => this.options.runner.search(params));
        this.queue = task.then(() => undefined, () => undefined);
        return task
            .then(result => {
            logger.log('search ok:', result.items.length, 'items');
            return { sources: toSources(result.items), truncated: false };
        });
    }
}
function toSources(items) {
    return items.map(item => ({
        url: item.href,
        ...item.title !== undefined ? { title: item.title } : {},
        ...item.body !== undefined ? { snippet: item.body } : {},
    }));
}
/** Whether `bin` resolves to an executable on PATH (POSIX colon-separated). */
function onPath(bin) {
    const dirs = process.env.PATH?.split(':') ?? [];
    return dirs.some(dir => existsSync(join(dir, bin)));
}
//# sourceMappingURL=provider.js.map