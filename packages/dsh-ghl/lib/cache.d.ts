/**
 * Issue cache (host half). A transparent `BaseIssue` wrapper in front of a
 * provider that adds TTL caching with ETag revalidation and a sliding-window
 * call budget, so the unauthenticated GitHub rate limit (60 req/h) is not
 * exceeded and repeated lookups are not re-requested. Time and budgets are
 * injected for testability.
 */
import type { BaseIssue, RepoRef } from './issues.ts';
interface CacheOptions {
    now?: () => number;
    ttlMs?: number;
    budgetPerHour?: number;
}
/** A TTL + ETag + budget-aware cache in front of a `BaseIssue` provider. */
export declare function createIssueCache(provider: BaseIssue, options?: CacheOptions): BaseIssue & {
    clear(repo: RepoRef): void;
};
export {};
