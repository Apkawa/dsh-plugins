import type { QueueStore } from './store.ts';
export type TokenTotals = {
    uncachedInputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    cacheWriteTokens: number;
};
export type FollowupMessage = {
    content: Array<{
        type: 'text';
        text: string;
    }>;
    source: {
        kind: 'user';
    };
};
export type WatcherAgent = {
    id: string;
    status: 'idle' | 'running';
    followup(message: FollowupMessage): void;
};
export type WatcherAgents = {
    list(): readonly WatcherAgent[];
    get(id: string): WatcherAgent | undefined;
    create(options: {
        sessionId: string;
        meta: {
            cwd: string;
        };
        agentPreset?: string;
    }): Promise<WatcherAgent>;
    resume(options: {
        resumeSessionId: string;
    }): Promise<WatcherAgent>;
};
export type WatcherDeps = {
    store: QueueStore;
    agents: WatcherAgents;
    workspaces: {
        /** Attach a session to the workspace at `workspacePath` (the session's cwd must resolve to it). */
        attach(sessionId: string, workspacePath: string): Promise<void>;
    };
    persistence: {
        stat(id: string): {
            header: {
                cwd: string;
            };
        } | undefined;
    };
    projections: {
        tokenUsage(id: string): TokenTotals | undefined;
    };
    events: {
        onAgentStatus(handler: (agentId: string, status: 'idle' | 'running') => void): void;
        onSessionEvent(handler: (session: {
            id: string;
        }, event: {
            type: string;
            data?: {
                reason?: string;
            };
        }) => void): void;
    };
};
export declare function createWatcher(deps: WatcherDeps): {
    start(): void;
    stop(): void;
    nudge(): void;
};
