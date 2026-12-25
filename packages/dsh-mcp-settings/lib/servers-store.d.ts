/**
 * MCP server settings store with two interchangeable paths: the configEditor
 * `rowOps` path (when the host provides it) and a fallback that reads and
 * rewrites the plugin patch file through an injectable atomic write seam.
 * The fallback ships a small targeted YAML dialect parser/serializer for the
 * row list (plain rows and the `insert:` items the host nests on 0.3.x) — no
 * YAML library (frozen deps; yaml/js-yaml are transitive-only). Server names
 * are validated and unique; a patch that would become empty is written as `[]`
 * because boot fails on empty/comment-only patch files.
 */
export type ServersStoreErrorCode = 'INVALID_SERVER_NAME' | 'DUPLICATE_SERVER_NAME';
export declare class ServersStoreError extends Error {
    readonly code: ServersStoreErrorCode;
    constructor(message: string, code: ServersStoreErrorCode);
}
export type StdioServerConfig = {
    serverName: string;
    transport: 'stdio';
    command: string;
    args: string[];
};
export type HttpServerConfig = {
    serverName: string;
    transport: 'streamable-http';
    url: string;
};
export type ServerConfig = StdioServerConfig | HttpServerConfig;
export type StdioServerEdit = Omit<StdioServerConfig, 'serverName'>;
export type HttpServerEdit = Omit<HttpServerConfig, 'serverName'>;
export type ServerEdit = StdioServerEdit | HttpServerEdit;
export type StoredServer = ServerConfig & {
    enabled: boolean;
};
/** One configEditor row as the store sees it (`inserted` and other extras are ignored). */
type ConfigRow = {
    id: string;
    name: string;
    config: Record<string, unknown>;
    disabled?: boolean;
};
type RowChange = {
    config?: Record<string, unknown>;
    disabled?: boolean;
};
export type RowOps = {
    configuration(): Promise<ConfigRow[]>;
    insert(row: {
        id: string;
        name: string;
        config: Record<string, unknown>;
    }): Promise<void>;
    editRow(id: string, change: RowChange): Promise<void>;
    remove(id: string): Promise<void>;
};
export type AtomicWrite = (filename: string, content: string) => Promise<void>;
export type ServersStoreOptions = {
    patchPath: string;
    rowOps?: RowOps;
    atomic?: AtomicWrite;
};
export interface ServersStore {
    list(): Promise<StoredServer[]>;
    add(server: ServerConfig): Promise<void>;
    edit(serverName: string, config: ServerEdit): Promise<void>;
    setEnabled(serverName: string, enabled: boolean): Promise<void>;
    remove(serverName: string): Promise<void>;
}
export declare function createServersStore(options: ServersStoreOptions): ServersStore;
export {};
