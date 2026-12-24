/**
 * Issue provider seam (host half). `BaseIssue` is the provider-agnostic
 * contract for read-only issue access; `GitHubIssue` is the GitHub
 * implementation over the public REST API (no token) and an injected
 * `Fetcher` boundary.
 */
import { Log } from '@apkawa/utils';
const logger = new Log('ghl');
/** The requested resource does not exist (GitHub 404). */
export class IssueNotFoundError extends Error {
    constructor(repo, number) {
        const target = number === undefined ? `${repo.owner}/${repo.repo}` : `issue ${number} in ${repo.owner}/${repo.repo}`;
        super(`not found: ${target}`);
        this.name = 'IssueNotFoundError';
    }
}
/** GitHub's rate limit is exhausted (HTTP 403/429). */
export class RateLimitError extends Error {
    constructor(status) {
        super(`GitHub rate limit exceeded (HTTP ${status})`);
        this.name = 'RateLimitError';
    }
}
/** The read-only GitHub issue provider over the public REST API (no token). */
export class GitHubIssue {
    fetcher;
    constructor(fetcher) {
        this.fetcher = fetcher;
    }
    listIssues(repo, params, opts) {
        return this.request(repo, issuesUrl(repo, params), undefined, opts, raw => raw.map(toIssue));
    }
    getIssue(repo, number, opts) {
        return this.request(repo, issueUrl(repo, number), number, opts, raw => toIssue(raw));
    }
    /**
     * Perform one GET against the public API, mapping failure statuses to
     * distinct errors. A sent `opts.etag` rides an `If-None-Match` header; a
     * 304 answer (no body) returns a null value with the etag sent.
     */
    async request(repo, url, number, opts, map) {
        logger.debug('request: GET', url);
        const etag = opts?.etag;
        const init = etag === undefined ? undefined : { headers: { 'if-none-match': etag } };
        const response = await this.fetcher(url, init);
        if (response.status === 403 || response.status === 429) {
            logger.error('rate limit', `GET ${url} → HTTP ${response.status}`);
            throw new RateLimitError(response.status);
        }
        if (response.status === 404) {
            logger.error('not found', `GET ${url} → HTTP 404`);
            throw new IssueNotFoundError(repo, number);
        }
        if (response.status === 304) {
            // A 304 is not ok but is a success here: the body is never parsed.
            const notModified = { value: null, status: 304 };
            if (etag !== undefined)
                notModified.etag = etag;
            return notModified;
        }
        if (!response.ok) {
            logger.error('GitHub API failure', `GET ${url} → HTTP ${response.status}`);
            throw new Error(`GitHub API HTTP ${response.status} for ${url}`);
        }
        const fresh = { value: map(await response.json()), status: response.status };
        const responseEtag = response.headers.get('etag');
        if (responseEtag !== null)
            fresh.etag = responseEtag;
        return fresh;
    }
}
/** The full public-API URL for one page of issues, with the optional query params serialized. */
export function issuesUrl(repo, params) {
    const search = new URLSearchParams();
    if (params?.state !== undefined)
        search.set('state', params.state);
    if (params?.perPage !== undefined)
        search.set('per_page', String(params.perPage));
    if (params?.page !== undefined)
        search.set('page', String(params.page));
    const query = search.toString();
    const url = `https://api.github.com/repos/${repo.owner}/${repo.repo}/issues`;
    return query === '' ? url : `${url}?${query}`;
}
/** The full public-API URL for a single issue. */
export function issueUrl(repo, number) {
    return `https://api.github.com/repos/${repo.owner}/${repo.repo}/issues/${number}`;
}
/** Map one GitHub issue object to the provider-agnostic `Issue` shape. */
function toIssue(raw) {
    const issue = raw;
    const labels = Array.isArray(issue.labels) ? issue.labels : [];
    return {
        number: issue.number,
        title: issue.title,
        state: issue.state,
        body: typeof issue.body === 'string' ? issue.body : '',
        htmlUrl: issue.html_url,
        labels: labels.map(label => label.name),
    };
}
//# sourceMappingURL=issues.js.map