import { randomUUID } from 'node:crypto';
export function createWatcher(deps) {
    let stopped = false;
    /** Pre-run token totals per item id, consumed by the completion stage. */
    const preSnapshots = new Map();
    /** Globally free = every live agent is idle; zero agents counts as free. */
    const isGloballyFree = () => deps.agents.list().every(agent => agent.status === 'idle');
    const interrupt = (item) => deps.store.update(item.id, { status: 'interrupted' });
    /**
     * Start the first queued item (file order) in its session: a fresh session
     * is created, a persisted one resumed, a live one continued. Every branch
     * delivers the item's text as the turn's prompt, and a freshly created
     * session is attached to the item's workspace. The pre-run token total is
     * recorded for the completion stage. A failure starting the session
     * interrupts the item rather than leaving it `running` blank. Only items this
     * process entered are candidates: an event wake must not pick up a row a
     * foreign writer put into the shared file.
     */
    const executeNext = async () => {
        const item = deps.store.list().find(candidate => candidate.status === 'queued' && deps.store.isIntake(candidate.id));
        if (item === undefined)
            return;
        const target = item.targetSessionId;
        const live = target === null ? undefined : deps.agents.get(target);
        if (target !== null && live === undefined && deps.persistence.stat(target) === undefined) {
            interrupt(item);
            return;
        }
        const sessionId = target === null ? randomUUID() : target;
        const totals = target === null ? undefined : deps.projections.tokenUsage(target);
        const preSnapshot = (totals?.uncachedInputTokens ?? 0) + (totals?.outputTokens ?? 0) + (totals?.cacheReadTokens ?? 0) + (totals?.cacheWriteTokens ?? 0);
        try {
            const options = { sessionId, meta: { cwd: item.workspacePath } };
            // Carry the preset only when present: a preset-less create stays key-free.
            if (item.agentPreset !== undefined)
                options.agentPreset = item.agentPreset;
            const agent = live ?? (target === null
                ? await deps.agents.create(options)
                : await deps.agents.resume({ resumeSessionId: target }));
            agent.followup({ content: [{ type: 'text', text: item.text }], source: { kind: 'user' } });
            if (target === null)
                await deps.workspaces.attach(sessionId, item.workspacePath);
        }
        catch {
            interrupt(item);
            return;
        }
        preSnapshots.set(item.id, preSnapshot);
        deps.store.update(item.id, { status: 'running', sessionId, startedAt: Date.now() });
    };
    // Dispatches are serialized: a queued item is created (or resumed) before the
    // next is picked, so concurrent wakes never start two items at once.
    let execution = Promise.resolve();
    const checkForNext = () => {
        if (stopped)
            return;
        if (!isGloballyFree())
            return;
        execution = execution.then(() => executeNext());
    };
    /**
     * Finish the running item of a session on turn/end: `done` on a completed
     * end, `interrupted` for any other reason, with the token delta against the
     * pre-run snapshot when post totals exist; then the normal next-check.
     */
    const completeSession = (session, event) => {
        const item = event.type === 'turn/end'
            ? deps.store.list().find(candidate => candidate.status === 'running' && candidate.sessionId === session.id)
            : undefined;
        if (item === undefined) {
            checkForNext();
            return;
        }
        const totals = deps.projections.tokenUsage(session.id);
        const post = totals === undefined
            ? undefined
            : totals.uncachedInputTokens + totals.outputTokens + totals.cacheReadTokens + totals.cacheWriteTokens;
        const pre = preSnapshots.get(item.id) ?? 0;
        const status = event.data?.reason === 'completed' ? 'done' : 'interrupted';
        deps.store.update(item.id, post === undefined
            ? { status, endedAt: Date.now() }
            : { status, endedAt: Date.now(), stats: { tokens: post - pre } });
        preSnapshots.delete(item.id);
        checkForNext();
    };
    const start = () => {
        // A restart resumes the queued items the file already holds.
        deps.store.adoptIntake();
        /** Restart recovery: running items whose session has no live agent are interrupted; live ones finish via turn/end. */
        deps.store.list()
            .filter(item => item.status === 'running' && item.sessionId !== undefined && deps.agents.get(item.sessionId) === undefined)
            .forEach(interrupt);
        deps.events.onAgentStatus(checkForNext);
        deps.events.onSessionEvent(completeSession);
        checkForNext();
    };
    const stop = () => {
        stopped = true;
    };
    return { start, stop, nudge: checkForNext };
}
//# sourceMappingURL=watcher.js.map