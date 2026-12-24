import type { QueueItem } from './types.ts';
/**
 * Synchronous cross-process store over one JSON file: a bare array of
 * {@link QueueItem}. Every mutation is an atomic read-modify-write serialized
 * by a `wx`-created `<filePath>.lock` sibling that records the holder's PID,
 * and the commit writes a random-suffix sibling with exclusive create at mode
 * 0o600, then renames it over the target. Both mirror the mechanism of
 * `withFileLock` and `writeFileAtomic` from `@deepseek-ai/dsh-atomic-write`,
 * whose API is async-only while this store's contract is synchronous.
 * Readers stay lock-free because the rename commit is atomic.
 */
export declare class QueueStore {
    private filePath;
    constructor(filePath: string);
    /** Ids entered through this instance: an `add()` here, or a queued item the file already held at startup. */
    private readonly intake;
    /** All items in file order; `[]` when the file does not exist yet. */
    list(): readonly QueueItem[];
    /**
     * Adopt the queued items already in the file, so a restart resumes them. The
     * file is shared across processes: an item written into it by another process
     * is listed but not adopted here, and runs only after a restart.
     */
    adoptIntake(): void;
    /** Whether this item entered through this instance, so the watcher may run it. */
    isIntake(id: string): boolean;
    add(input: {
        text: string;
        workspacePath: string;
        targetSessionId: string | null;
        agentPreset?: string;
    }): QueueItem;
    /** Move the item to `toIndex` in the post-removal list; returns the new order. */
    reorder(id: string, toIndex: number): readonly QueueItem[];
    editText(id: string, text: string): QueueItem;
    remove(id: string): void;
    update(id: string, patch: Partial<Pick<QueueItem, 'status' | 'sessionId' | 'stats' | 'startedAt' | 'endedAt'>>): QueueItem;
    private mutate;
}
