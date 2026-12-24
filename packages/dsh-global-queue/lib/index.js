/**
 * The global-queue plugin, host face. The queue store, the watcher, and the
 * /global-queue RPC route are composed in `apply`.
 */
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import z from '@deepseek-ai/schemastery';
import { resolveDshHome } from '@deepseek-ai/dsh-home-paths';
import { QueueStore } from "./queue/store.js";
import { createWatcher } from "./queue/watcher.js";
import { mountChannel } from "./rpc.js";
export const name = 'global-queue';
/** The host services the watcher reads; declared so `ctx.<name>` resolves in `apply`. */
export const inject = ['agents', 'sessions', 'sessionPersistence', 'sessionProjections', 'workspaceRegistry', 'agentDefaultModel', 'agentPresets'];
export const Config = z.object({
    /** Queue file (default: $DSH_HOME/.global-queue.json). */
    path: z.string().default(join(resolveDshHome(), '.global-queue.json')),
});
/** Adapt a live host agent to the watcher's pinned agent interface. */
const toWatcherAgent = (agent) => ({
    id: agent.id,
    status: agent.status,
    followup: (message) => agent.followup({ id: randomUUID(), role: 'user', content: message.content, source: message.source }),
});
export async function apply(ctx, config) {
    const store = new QueueStore(config.path);
    // The watcher reads persistence.stat synchronously, but the host seam is async:
    // pre-load the stat of every queued target session so the synchronous read is
    // always a hit for the items present at boot.
    const statCache = new Map();
    const loadStat = (id) => {
        if (statCache.has(id))
            return Promise.resolve();
        return ctx.sessionPersistence.stat(id).then(snapshot => {
            statCache.set(id, snapshot === undefined ? undefined : { header: { cwd: snapshot.header.cwd ?? '' } });
        }, () => {
            statCache.set(id, undefined);
        });
    };
    await Promise.all(store.list().map(item => item.targetSessionId).filter((id) => id !== null).map(loadStat));
    const deps = {
        store,
        agents: {
            list: () => ctx.agents.list().map(toWatcherAgent),
            get: (id) => {
                const agent = ctx.agents.get(id);
                if (agent === undefined)
                    return undefined;
                return toWatcherAgent(agent);
            },
            // Create (or resume) the session, then fetch its live handle so the
            // watcher can deliver the item's text as the turn's prompt. A failure
            // rejects, which the watcher turns into an `interrupted` item. The
            // session's model is bound like the normal session path: without it the
            // deployment's `{{model}}` prompt variable resolves empty and the
            // assembly throws.
            create: async ({ sessionId, meta, agentPreset }) => {
                const selection = ctx.agentDefaultModel.currentSelection();
                const options = {
                    sessionId,
                    agentOptions: { provider: selection.provider, model: selection.model },
                    meta: { cwd: meta.cwd },
                };
                // The item carries a preset id: resolve it before create (a failure
                // rejects cleanly, which the watcher turns into an `interrupted`
                // item) and mount it on the created agent via setup.
                if (agentPreset !== undefined) {
                    const preset = await ctx.agentPresets.resolve(agentPreset);
                    options.meta.agentPreset = preset.id;
                    options.setup = async (agentCtx) => { await ctx.agentPresets.mount(agentCtx, preset.id); };
                }
                await ctx.agents.create(options);
                const agent = ctx.agents.get(sessionId);
                if (agent === undefined)
                    throw new Error(`global-queue: agent not found after create: ${sessionId}`);
                return toWatcherAgent(agent);
            },
            resume: async ({ resumeSessionId }) => {
                const stat = await ctx.sessionPersistence.stat(resumeSessionId);
                const options = { resumeSessionId };
                // The session's header may carry a stored agent preset: re-mount it on
                // the resumed agent via setup (the preset is locked to the session, so
                // it is only re-mounted, never changed).
                const agentPreset = stat?.header.agentPreset;
                if (agentPreset !== undefined) {
                    options.setup = async (agentCtx) => { await ctx.agentPresets.mount(agentCtx, agentPreset); };
                }
                await ctx.agents.resume(options);
                const agent = ctx.agents.get(resumeSessionId);
                if (agent === undefined)
                    throw new Error(`global-queue: agent not found after resume: ${resumeSessionId}`);
                return toWatcherAgent(agent);
            },
        },
        workspaces: {
            // Resolve (creating if needed) the workspace for the item's directory,
            // then attach the freshly created session to it.
            attach: (sessionId, workspacePath) => ctx.workspaceRegistry.create(workspacePath).then(workspace => workspace.attachSession(sessionId)),
        },
        persistence: {
            stat: (id) => statCache.get(id),
        },
        projections: {
            tokenUsage: (id) => {
                const session = ctx.sessions.get(id);
                if (session === undefined)
                    return undefined;
                return ctx.sessionProjections.stateOf(session, 'tokenUsage')?.totals;
            },
        },
        events: {
            onAgentStatus: (handler) => {
                ctx.on('agent/status', ({ agent, status }) => handler(agent.id, status));
            },
            onSessionEvent: (handler) => {
                ctx.on('session/event', (session, event) => {
                    const reason = event.type === 'turn/end' ? event.data?.reason?.kind : undefined;
                    if (reason === undefined) {
                        handler(session, { type: event.type });
                        return;
                    }
                    handler(session, { type: event.type, data: { reason } });
                });
            },
        },
    };
    const watcher = createWatcher(deps);
    // Mount the /global-queue RPC channel on the host web server. On dsh
    // 0.2.0-rc.2 the host's rpc-host effect registers in a context without
    // webServer, so the channel's route is mounted here: inject webServer,
    // then register the prefix route from the context the injection returns.
    // The channel's `add` wakes the watcher so a freshly queued item starts even
    // with no live agent to fire an `agent/status` event.
    ctx.inject(['webServer'], webCtx => {
        webCtx.effect(() => mountChannel(store, webCtx.webServer, watcher.nudge), 'global-queue: /global-queue channel');
    });
    watcher.start();
    return () => watcher.stop();
}
//# sourceMappingURL=index.js.map