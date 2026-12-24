/**
 * The global-queue plugin, host face. The queue store, the watcher, and the
 * /global-queue RPC route are composed in `apply`.
 */
import type { Context } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
import { type TokenTotals } from './queue/watcher.ts';
import { type WebServerRegistry } from './rpc.ts';
export declare const name = "global-queue";
/** The host services the watcher reads; declared so `ctx.<name>` resolves in `apply`. */
export declare const inject: string[];
export interface Config {
    path: string;
}
export declare const Config: z<Config>;
/** The user message the host agent's followup accepts (id and role added over the watcher's message). */
type LiveUserMessage = {
    id: string;
    role: 'user';
    content: Array<{
        type: 'text';
        text: string;
    }>;
    source: {
        kind: 'user';
    };
};
/** A live agent, as this plugin consumes it. */
interface LiveAgent {
    id: string;
    status: 'idle' | 'running';
    followup(message: LiveUserMessage): void;
}
/** Per-agent model options (`ctx.agents.create`'s `agentOptions`), as this plugin consumes them. */
interface AgentOptionsMirror {
    provider?: string;
    model?: string;
    reasoningEffort?: string;
    maxTokens?: number;
}
/** The agent registry seam (`ctx.agents`), as this plugin consumes it. */
interface AgentsSeam {
    list(): LiveAgent[];
    get(id: string): LiveAgent | undefined;
    create(options: {
        sessionId: string;
        agentOptions?: AgentOptionsMirror;
        meta: {
            cwd: string;
            agentPreset?: string;
        };
        setup?: (agentCtx: Context) => Promise<void>;
    }): Promise<{
        agent: LiveAgent;
    }>;
    resume(options: {
        resumeSessionId: string;
        setup?: (agentCtx: Context) => Promise<void>;
    }): Promise<{
        agent: LiveAgent;
    }>;
}
/** The agent-preset registry seam (`ctx.agentPresets`), as this plugin consumes it. */
interface AgentPresetsSeam {
    resolve(id?: string): Promise<{
        id: string;
    }>;
    mount(agentCtx: Context, id: string): Promise<{
        id: string;
    }>;
}
/** The default-model selection service (`ctx.agentDefaultModel`), as this plugin consumes it. */
interface AgentDefaultModelSeam {
    currentSelection(): {
        provider: string;
        model: string;
        reasoningEffort?: string;
    };
}
/** A live session, as this plugin consumes it. */
interface LiveSession {
    id: string;
}
/** The session store seam (`ctx.sessions`), as this plugin consumes it. */
interface SessionsSeam {
    get(id: string): LiveSession | undefined;
}
/** The session-persistence seam (`ctx.sessionPersistence`), as this plugin consumes it. */
interface PersistenceSeam {
    stat(id: string): Promise<{
        header: {
            cwd?: string;
            agentPreset?: string;
        };
    } | undefined>;
}
/** The session-projections seam (`ctx.sessionProjections`), as this plugin consumes it. */
interface ProjectionsSeam {
    stateOf(session: LiveSession, key: 'tokenUsage'): {
        totals: TokenTotals;
    } | undefined;
}
/** A workspace record, as this plugin consumes it: only attaching a session matters. */
interface WorkspaceSeam {
    attachSession(sessionId: string): Promise<void>;
}
/**
 * The workspace registry seam (`ctx.workspaceRegistry`), as this plugin consumes
 * it. `create` resolves (creating if needed) the workspace for an existing
 * directory, so a freshly created session can be attached to it.
 */
interface WorkspaceRegistrySeam {
    create(path: string, title?: string): Promise<WorkspaceSeam>;
}
/** A session event, as this plugin consumes it (only the `turn/end` reason matters). */
interface SessionEventMirror {
    type: string;
    data?: {
        reason?: {
            kind: string;
        };
    };
}
declare module '@deepseek-ai/cordis' {
    interface Context {
        /** The live agent registry. */
        agents: AgentsSeam;
        /** The live session store. */
        sessions: SessionsSeam;
        /** Durable session persistence (headers). */
        sessionPersistence: PersistenceSeam;
        /** Live session-projection state. */
        sessionProjections: ProjectionsSeam;
        /** Durable workspace records (session-to-workspace attachment). */
        workspaceRegistry: WorkspaceRegistrySeam;
        /** The default-model selection (bound to freshly created sessions). */
        agentDefaultModel: AgentDefaultModelSeam;
        /** The agent-preset registry (resolved and mounted onto created agents). */
        agentPresets: AgentPresetsSeam;
        /** The host web server's route registry. */
        webServer: WebServerRegistry;
    }
    interface Events {
        /** An agent's status flipped (`idle` ⇄ `running`). */
        'agent/status'(payload: {
            agent: LiveAgent;
            status: 'idle' | 'running';
        }): void;
        /** A session event was recorded. */
        'session/event'(session: LiveSession, event: SessionEventMirror): void;
    }
}
export declare function apply(ctx: Context, config: Config): Promise<() => void>;
export {};
