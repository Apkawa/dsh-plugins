/**
 * The mcp-settings plugin, host face: the composition root. It feature-detects
 * the configEditor row ops (0.3.x) against the profile patch file fallback
 * (both versions), builds the tested servers store over the chosen path, and
 * serves the /mcp-settings RPC channel the browser halves call. It computes
 * nothing itself; every rule lives in a module that is unit-tested on its own.
 */
import { mountChannel } from "./rpc.js";
import { createServersStore } from "./servers-store.js";
export const name = 'mcp-settings';
/** No static services: `apply` reads both seams through dynamic `ctx.inject`. */
export const inject = [];
export function apply(ctx) {
    ctx.inject(['configEditor'], cctx => {
        const store = makeStore(cctx.configEditor);
        // On both matrix versions the host's rpc effect registers in a context
        // without webServer, so the channel's prefix route is mounted here through
        // the host's own proven pattern: nested inject, register from the injected
        // context (model-settings does the same for /model-settings).
        cctx.inject(['webServer'], webCtx => {
            webCtx.effect(() => mountChannel(store, webCtx.webServer), 'mcp-settings: /mcp-settings channel');
        });
    });
}
/** Build the store over the version-appropriate path. */
function makeStore(editor) {
    // The file-path store doubles as the rowOps path's disabled-flip writer:
    // ConfigEditor's editRow replaces only the row config, while `disabled` is a
    // row-level patch flag outside config, so toggles go through the patch file
    // (atomic write, mode 0o600, reconciled live by the host config watcher —
    // the e2e writeSettings precedent).
    const patchWrites = createServersStore({ patchPath: editor.documentPath });
    if (typeof editor.insert !== 'function' || typeof editor.editRow !== 'function' || typeof editor.remove !== 'function')
        return patchWrites;
    return createServersStore({ patchPath: editor.documentPath, rowOps: rowOpsOf(editor, patchWrites) });
}
/** Adapt the 0.3.x configEditor row ops to the store's RowOps seam. */
function rowOpsOf(editor, patchWrites) {
    return {
        configuration: async () => editor.configuration().map(row => ({ id: row.entry.options.id, name: row.entry.options.name, config: row.entry.options.config ?? {}, disabled: row.entry.options.disabled === true })),
        insert: row => editor.insert(row),
        editRow: async (id, change) => {
            if (change.disabled !== undefined) {
                // Row ids are `mcp-<serverName>` (the store's convention); the name keys the patch write.
                await patchWrites.setEnabled(id.slice('mcp-'.length), change.disabled !== true);
                return;
            }
            await editor.editRow(rowEntry(editor, id), () => change.config ?? {});
        },
        remove: id => editor.remove(rowEntry(editor, id)),
    };
}
/** The live entry for a row id; a missing row fails the write loudly. */
function rowEntry(editor, id) {
    const entry = editor.entries().find(candidate => candidate.options.id === id);
    if (entry === undefined)
        throw new Error(`mcp-settings: row "${id}" is not in the profile`);
    return entry;
}
//# sourceMappingURL=index.js.map