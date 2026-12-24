import type { Scene } from './scene.ts';
export type History = {
    push(scene: Scene): void;
    undo(): Scene | null;
    current(): Scene | null;
    canUndo(): boolean;
};
/** Snapshot history over immutable scenes — the scene reference itself is stored. */
export declare function createHistory(limit?: number): History;
