/**
 * Issue provider seam (host half). `BaseIssue` is the provider-agnostic
 * contract for read-only issue access; `GitHubIssue` is the GitHub
 * implementation over the public REST API (no token) and an injected
 * `Fetcher` boundary.
 */
/** A repository coordinate. */
export interface RepoRef {
    owner: string;
    repo: string;
}
/** A single issue as the plugin consumes it. */
export interface Issue {
    number: number;
    title: string;
    state: 'open' | 'closed';
    /** The issue body; empty when the API returned null. */
    body: string;
    htmlUrl: string;
    /** Label names; empty when the issue has none. */
    labels: string[];
}
/** Parameters for `BaseIssue.listIssues`. */
export interface ListIssuesParams {
    state?: 'open' | 'closed' | 'all';
    /** Page size (GitHub caps at 100). */
    perPage?: number;
    /** 1-based page index. */
    page?: number;
}
/**
 * One page of issues. The GitHub list reply is a bare JSON array; pagination
 * rides the `Link` header, which is out of scope for the provider contract.
 */
export type IssueListResult = Issue[];
/** An injected HTTP boundary; production passes the global fetch. */
export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;
/**
 * The outcome of one issue read. `value` is null on a 304 (the body is not
 * parsed); `status` is the HTTP status; `etag` is the response's fresh ETag
 * when present (the etag sent on a 304).
 */
export interface IssueResult<T> {
    value: T | null;
    status: number;
    etag?: string;
}
/**
 * The provider-agnostic issue contract. Future providers (Gitea, Gitverse)
 * implement this; no GitHub-specific fields leak into it.
 */
export interface BaseIssue {
    listIssues(repo: RepoRef, params?: ListIssuesParams, opts?: {
        etag?: string;
    }): Promise<IssueResult<IssueListResult>>;
    getIssue(repo: RepoRef, number: number, opts?: {
        etag?: string;
    }): Promise<IssueResult<Issue>>;
}
/** The requested resource does not exist (GitHub 404). */
export declare class IssueNotFoundError extends Error {
    constructor(repo: RepoRef, number?: number);
}
/** GitHub's rate limit is exhausted (HTTP 403/429). */
export declare class RateLimitError extends Error {
    constructor(status: number);
}
/** The read-only GitHub issue provider over the public REST API (no token). */
export declare class GitHubIssue implements BaseIssue {
    private readonly fetcher;
    constructor(fetcher: Fetcher);
    listIssues(repo: RepoRef, params?: ListIssuesParams, opts?: {
        etag?: string;
    }): Promise<IssueResult<IssueListResult>>;
    getIssue(repo: RepoRef, number: number, opts?: {
        etag?: string;
    }): Promise<IssueResult<Issue>>;
    /**
     * Perform one GET against the public API, mapping failure statuses to
     * distinct errors. A sent `opts.etag` rides an `If-None-Match` header; a
     * 304 answer (no body) returns a null value with the etag sent.
     */
    private request;
}
/** The full public-API URL for one page of issues, with the optional query params serialized. */
export declare function issuesUrl(repo: RepoRef, params?: ListIssuesParams): string;
/** The full public-API URL for a single issue. */
export declare function issueUrl(repo: RepoRef, number: number): string;
