/** Annotation tools; a shape kind is the tool that produced it. `select` is a pointer
 * tool and never produces a shape, so no shape kind carries it. */
export type EditorTool = 'select' | 'marker' | 'highlighter' | 'arrow' | 'rect' | 'text' | 'step' | 'speech' | 'leader';
/** Image-space point. */
export type Point = {
    x: number;
    y: number;
};
/**
 * Image-space bbox: origin corner, size, rotation in radians about the bbox
 * center. Shape payloads are stored in local coords relative to the origin, so
 * a transform moves, stretches and rotates them.
 */
export type Transform = {
    x: number;
    y: number;
    w: number;
    h: number;
    rotation: number;
};
export type SceneDefaults = {
    color: string;
    width: number;
};
/** Scene defaults plus the opacity a kind draws with. */
export type ResolvedDefaults = SceneDefaults & {
    opacity: number;
};
type ShapeBase = {
    id: string;
    kind: EditorTool;
    color: string;
    width: number;
    opacity: number;
    transform: Transform;
};
export type FreehandShape = ShapeBase & {
    kind: 'marker' | 'highlighter';
    points: number[];
};
export type ArrowShape = ShapeBase & {
    kind: 'arrow';
    from: [number, number];
    to: [number, number];
};
export type RectShape = ShapeBase & {
    kind: 'rect';
    fill?: string;
};
export type TextShape = ShapeBase & {
    kind: 'text';
    text: string;
    fontSize: number;
};
/** A numbered badge: the digit is derived from scene order at draw time, so the shape stores no payload. */
export type StepShape = ShapeBase & {
    kind: 'step';
};
/** A speech balloon: an ellipse filling the bbox plus a tail converging on `anchor`, which is bbox-local like an arrow endpoint and may lie outside the bbox. */
export type SpeechShape = ShapeBase & {
    kind: 'speech';
    anchor: Point;
    text: string;
    fontSize: number;
};
/**
 * A callout: a dot at `from`, a shaft to `to`, a fixed-length horizontal shelf running from `to`
 * away from the shaft and a label anchored at the shelf's far tip.
 * Endpoints are bbox-local like arrow endpoints; the box is the dot-to-shelf geometry, never the label.
 */
export type LeaderShape = ShapeBase & {
    kind: 'leader';
    from: [number, number];
    to: [number, number];
    text: string;
    fontSize: number;
};
export type Shape = FreehandShape | ArrowShape | RectShape | TextShape | StepShape | SpeechShape | LeaderShape;
/** Shape without a minted id yet; an explicit `id` is honoured over the counter. */
export type ShapeDraft = (Omit<FreehandShape, 'id'> & {
    id?: string;
}) | (Omit<ArrowShape, 'id'> & {
    id?: string;
}) | (Omit<RectShape, 'id'> & {
    id?: string;
}) | (Omit<TextShape, 'id'> & {
    id?: string;
}) | (Omit<StepShape, 'id'> & {
    id?: string;
}) | (Omit<SpeechShape, 'id'> & {
    id?: string;
}) | (Omit<LeaderShape, 'id'> & {
    id?: string;
});
/** Injectable ID minting — deterministic in tests, never crypto. */
export type IdSource = {
    nextId(): string;
};
export type Scene = {
    shapes: readonly Shape[];
    defaults: SceneDefaults;
    nextId: () => string;
};
export declare const DEFAULT_COLOR = "#E5484D";
export declare const HIGHLIGHTER_COLOR = "#FFD666";
export declare const DEFAULT_WIDTH = 8;
export declare const HIGHLIGHTER_WIDTH = 14;
export declare const DEFAULT_OPACITY = 1;
export declare const HIGHLIGHTER_OPACITY = 0.4;
export declare const DEFAULT_FONT_SIZE = 18;
/** A step badge must stay readable: drawStep paints the digit at diameter/2, so the smallest badge is 2× the default font. */
export declare const MIN_STEP_SIZE: number;
export declare const FONT_SIZE_PRESETS: readonly number[];
/** Estimated glyph metrics: the pure model has no font engine, so a text box is an estimate the renderer corrects. */
export declare const GLYPH_WIDTH = 0.6;
export declare const LINE_HEIGHT = 1.5;
export declare const COLOR_PRESETS: readonly string[];
export declare const WIDTH_PRESETS: readonly number[];
/** Starting color of each tool: select keeps the yellow highlight color, drawing tools start red. */
export declare const TOOL_DEFAULT_COLORS: Record<EditorTool, string>;
export declare function defaultToolColor(tool: EditorTool): string;
/** Starting thickness of each tool: the highlighter starts at its own 14 px, the thin-line tools — arrow, rect, leader — plus the step ring at 4 px, every other tool at the default width. */
export declare const TOOL_DEFAULT_WIDTHS: Record<EditorTool, number>;
export declare function defaultToolWidth(tool: EditorTool): number;
/** Extent of a label: the widest line sets the width, every line is LINE_HEIGHT tall. */
export declare function textExtent(text: string, fontSize: number): {
    w: number;
    h: number;
};
/** Callout dot radius as a multiple of the stroke width: thicker than the shaft, so hit and render draw and catch the same dot. */
export declare const LEADER_DOT_RADIUS_FACTOR = 1.5;
/** Fixed shelf length in world px, text-independent: the old text-derived default span. */
export declare const LEADER_SHELF_LENGTH = 43;
/** Gap between the shelf's far tip and the label ink, world px: the label sits past the tip so its ink never overlaps the shelf's. */
export declare const LEADER_LABEL_GAP = 12;
/**
 * Span of a callout shelf: it starts at the shaft tip `to` and runs away from the shaft — rightward
 * on a right drag, leftward on a left drag — for the fixed length, at the shelf's own y. A vertical
 * drag (dx === 0) has no direction to flip on, so it keeps the right span.
 */
export declare function leaderShelfSpan(from: readonly [number, number], to: readonly [number, number]): {
    x0: number;
    x1: number;
    y: number;
};
export declare function counterIds(start?: number): IdSource;
export declare function createScene(initial?: readonly Shape[], ids?: IdSource): Scene;
/** Kind-specific overrides; the highlighter keeps the chosen color and thickness and overrides only opacity. */
export declare function defaultsFor(kind: EditorTool, base: SceneDefaults): ResolvedDefaults;
export declare function addShape(scene: Scene, draft: ShapeDraft): Scene;
export declare function removeShape(scene: Scene, id: string): Scene;
/** Swap one shape in place; the stacking order is preserved. */
export declare function replaceShape(scene: Scene, id: string, shape: Shape): Scene;
export declare function shapesOf(scene: Scene): readonly Shape[];
export declare function shapeOf(scene: Scene, id: string): Shape | undefined;
export declare function setDefaults(scene: Scene, patch: Partial<SceneDefaults>): Scene;
export {};
