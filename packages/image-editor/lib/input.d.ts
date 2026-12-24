import type { EditorTool, Point, Scene, SceneDefaults, Transform } from './scene.ts';
import type { View, ViewBounds } from './view.ts';
/** Everything the gesture layer needs from the host; all editing goes through it. */
export type InputApi = {
    scene(): Scene;
    view(): View;
    viewBounds(): ViewBounds;
    tool(): EditorTool | null;
    defaults(): SceneDefaults;
    selectedIds(): readonly string[];
    setView(view: View): void;
    select(ids: readonly string[]): void;
    /** The rubber band currently being dragged, or null once the gesture ends. */
    marquee(rect: Transform | null): void;
    preview(scene: Scene): void;
    commit(scene: Scene): void;
    undo(): void;
    /** Opens the editing field at `anchor`; `id` edits an existing label in place. */
    editText(anchor: Point, id?: string): void;
    /** Sets the canvas CSS cursor; an empty string restores the plain default. */
    setCursor(css: string): void;
};
/**
 * Wires pointer/wheel/keyboard gestures onto the canvas. All math happens in the
 * pure modules; this layer only translates events into canvas-local screen and
 * world points and routes them to the api. Returns the detach function.
 */
export declare function attachInput(canvas: HTMLCanvasElement, api: InputApi): () => void;
