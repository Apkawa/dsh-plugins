import type { EditorTool, Point, SceneDefaults, ShapeDraft } from './scene.ts';
/** One drawing gesture: plain state, driven by `{x, y}` points from the input layer. */
export type Gesture = {
    extend(point: Point): void;
    finish(): ShapeDraft;
};
/** Text content comes from the UI, not from the drag — the drag only places the anchor. Embedded newlines are kept as separate lines. */
export type TextGesture = Gesture & {
    withText(text: string, fontSize?: number): void;
};
export type DrawingTool = {
    kind: EditorTool;
    begin(point: Point, defaults: SceneDefaults): Gesture;
};
/** A placed label or balloon: the gesture only positions it, the content arrives through `withText`. */
export type TextTool<K extends EditorTool = EditorTool> = {
    kind: K;
    begin(point: Point, defaults: SceneDefaults): TextGesture;
};
export type ToolRegistry = {
    marker: DrawingTool;
    highlighter: DrawingTool;
    arrow: DrawingTool;
    rect: DrawingTool;
    text: TextTool<'text'>;
    step: DrawingTool;
    speech: TextTool<'speech'>;
    leader: DrawingTool;
};
/** Toolbar order. `select` is a pointer tool: it has no gesture in the drawing registry. */
export declare const EDITOR_TOOLS: readonly EditorTool[];
export declare const toolRegistry: ToolRegistry;
