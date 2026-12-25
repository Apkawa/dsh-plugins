/**
 * Atomic file replacement mirroring dsh's @deepseek-ai/dsh-atomic-write:
 * content lands in a random-suffix sibling opened with exclusive create
 * (`wx`), then renames over the target, so readers observe either the old or
 * the new complete content. Windows renames retry transient interference for
 * a bounded interval; any remaining failure removes the temp file and
 * rethrows. Crash durability (fsync) is out of scope.
 */
export interface WriteFileAtomicOptions {
    /** Permission bits stamped on the fresh temp inode and carried through the rename. */
    mode?: number;
    /** Permission bits for parent directories this call creates; omission uses the mkdir default. */
    dirMode?: number;
    /** Rename seam (tests inject failing renames). */
    rename?: (from: string, to: string) => Promise<void>;
    /** Backoff seam (tests inject a no-op delay). */
    delay?: (ms: number) => Promise<void>;
    /** Platform the transient-rename policy applies to; defaults to process.platform. */
    platform?: NodeJS.Platform;
}
/** Replace `filename` with `content` in one atomic step, creating parent directories. */
export declare function writeFileAtomic(filename: string, content: string, options?: WriteFileAtomicOptions): Promise<void>;
