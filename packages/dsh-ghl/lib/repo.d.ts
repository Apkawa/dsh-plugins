/**
 * Repo detection (host half). Derives a `RepoRef` from a git remote URL so the
 * plugin knows which GitHub repository to query. `resolveWorkspacePath`
 * resolves which workspace's git remote to read; `detectRepo` composes the
 * injected remote-URL boundary with that resolution; `gitRemoteUrl` is the
 * production boundary that shells out to `git remote get-url origin`.
 */
import type { RepoRef } from './issues.ts';
/**
 * The origin remote URL of the working tree rooted at `cwd` (the process CWD
 * when omitted): the only place git is invoked. A given `cwd` must carry its
 * own git root (`.git` directory or file) — git's parent search must not leak
 * an enclosing repository's remote — and a failing command (no git, no origin
 * remote) also resolves null, so detection degrades to "no repo" instead of
 * throwing.
 */
export declare function gitRemoteUrl(cwd?: string): Promise<string | null>;
/** Parse a GitHub remote URL into `{owner, repo}`; null for non-GitHub/malformed. */
export declare function parseGithubRemote(url: string): RepoRef | null;
/** The workspace whose git remote to read. */
export type WorkspaceResolution = {
    ok: true;
    path: string;
} | {
    ok: false;
    code: 'no-workspace' | 'ambiguous-workspace';
    message: string;
};
/**
 * Resolve the workspace whose git remote to read: a non-empty payload path
 * wins, else exactly one registered workspace wins; zero → no-workspace, more
 * than one → ambiguous-workspace (the message lists the paths).
 */
export declare function resolveWorkspacePath(payloadPath: string | undefined, workspaces: readonly {
    path: string;
}[]): WorkspaceResolution;
/** The outcome of a workspace-aware repo detection. */
export type DetectionResult = {
    ok: true;
    repo: RepoRef;
} | {
    ok: false;
    code: 'no-workspace' | 'ambiguous-workspace' | 'no-remote' | 'not-github';
    message: string;
};
/**
 * Derive the repo from the injected remote-URL boundary at the resolved
 * workspace: resolution failures pass through, a null URL is no-remote, a
 * non-GitHub URL is not-github.
 */
export declare function detectRepo(getRemoteUrl: (cwd: string) => Promise<string | null>, resolution: WorkspaceResolution): Promise<DetectionResult>;
