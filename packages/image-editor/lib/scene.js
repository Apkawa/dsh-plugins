export const DEFAULT_COLOR = '#E5484D';
export const HIGHLIGHTER_COLOR = '#FFD666';
export const DEFAULT_WIDTH = 8;
export const HIGHLIGHTER_WIDTH = 14;
export const DEFAULT_OPACITY = 1;
export const HIGHLIGHTER_OPACITY = 0.4;
export const DEFAULT_FONT_SIZE = 18;
/** A step badge must stay readable: drawStep paints the digit at diameter/2, so the smallest badge is 2× the default font. */
export const MIN_STEP_SIZE = 2 * DEFAULT_FONT_SIZE;
export const FONT_SIZE_PRESETS = [12, 14, 18, 24, 32, 48];
/** Estimated glyph metrics: the pure model has no font engine, so a text box is an estimate the renderer corrects. */
export const GLYPH_WIDTH = 0.6;
export const LINE_HEIGHT = 1.5;
export const COLOR_PRESETS = [
    DEFAULT_COLOR,
    HIGHLIGHTER_COLOR,
    '#F5A623',
    '#2F80ED',
    '#27AE60',
    '#9B51E0',
    '#1A1A1A',
    '#FFFFFF',
];
export const WIDTH_PRESETS = [2, 4, 8, 14];
/** Starting color of each tool: select keeps the yellow highlight color, drawing tools start red. */
export const TOOL_DEFAULT_COLORS = {
    select: HIGHLIGHTER_COLOR,
    marker: DEFAULT_COLOR,
    highlighter: DEFAULT_COLOR,
    arrow: DEFAULT_COLOR,
    rect: DEFAULT_COLOR,
    text: DEFAULT_COLOR,
    step: DEFAULT_COLOR,
    speech: DEFAULT_COLOR,
    leader: DEFAULT_COLOR,
};
export function defaultToolColor(tool) {
    return TOOL_DEFAULT_COLORS[tool];
}
/** Starting thickness of each tool: the highlighter starts at its own 14 px, the thin-line tools — arrow, rect, leader — plus the step ring at 4 px, every other tool at the default width. */
export const TOOL_DEFAULT_WIDTHS = {
    select: DEFAULT_WIDTH,
    marker: DEFAULT_WIDTH,
    highlighter: HIGHLIGHTER_WIDTH,
    arrow: 4,
    rect: 4,
    text: DEFAULT_WIDTH,
    step: 4,
    speech: DEFAULT_WIDTH,
    leader: 4,
};
export function defaultToolWidth(tool) {
    return TOOL_DEFAULT_WIDTHS[tool];
}
/** Extent of a label: the widest line sets the width, every line is LINE_HEIGHT tall. */
export function textExtent(text, fontSize) {
    const lines = text.split('\n');
    return {
        w: lines.reduce((widest, line) => Math.max(widest, line.length * GLYPH_WIDTH * fontSize), 0),
        h: lines.length * fontSize * LINE_HEIGHT,
    };
}
/** Callout dot radius as a multiple of the stroke width: thicker than the shaft, so hit and render draw and catch the same dot. */
export const LEADER_DOT_RADIUS_FACTOR = 1.5;
/** Fixed shelf length in world px, text-independent: the old text-derived default span. */
export const LEADER_SHELF_LENGTH = 43;
/** Gap between the shelf's far tip and the label ink, world px: the label sits past the tip so its ink never overlaps the shelf's. */
export const LEADER_LABEL_GAP = 12;
/**
 * Span of a callout shelf: it starts at the shaft tip `to` and runs away from the shaft — rightward
 * on a right drag, leftward on a left drag — for the fixed length, at the shelf's own y. A vertical
 * drag (dx === 0) has no direction to flip on, so it keeps the right span.
 */
export function leaderShelfSpan(from, to) {
    if (to[0] - from[0] < 0)
        return { x0: to[0] - LEADER_SHELF_LENGTH, x1: to[0], y: to[1] };
    return { x0: to[0], x1: to[0] + LEADER_SHELF_LENGTH, y: to[1] };
}
export function counterIds(start = 1) {
    let n = start;
    return { nextId: () => `shape-${n++}` };
}
export function createScene(initial = [], ids = counterIds()) {
    return Object.freeze({
        shapes: Object.freeze([...initial]),
        defaults: { color: DEFAULT_COLOR, width: DEFAULT_WIDTH },
        nextId: ids.nextId,
    });
}
/** Kind-specific overrides; the highlighter keeps the chosen color and thickness and overrides only opacity. */
export function defaultsFor(kind, base) {
    if (kind === 'highlighter') {
        return { color: base.color, width: base.width, opacity: HIGHLIGHTER_OPACITY };
    }
    return { color: base.color, width: base.width, opacity: DEFAULT_OPACITY };
}
export function addShape(scene, draft) {
    return withShapes(scene, [...scene.shapes, { ...draft, id: draft.id ?? scene.nextId() }]);
}
export function removeShape(scene, id) {
    return withShapes(scene, scene.shapes.filter((shape) => shape.id !== id));
}
/** Swap one shape in place; the stacking order is preserved. */
export function replaceShape(scene, id, shape) {
    return withShapes(scene, scene.shapes.map((existing) => (existing.id === id ? shape : existing)));
}
export function shapesOf(scene) {
    return scene.shapes;
}
export function shapeOf(scene, id) {
    return scene.shapes.find((shape) => shape.id === id);
}
export function setDefaults(scene, patch) {
    return Object.freeze({
        shapes: scene.shapes,
        defaults: { color: patch.color ?? scene.defaults.color, width: patch.width ?? scene.defaults.width },
        nextId: scene.nextId,
    });
}
function withShapes(scene, shapes) {
    return Object.freeze({ shapes: Object.freeze(shapes), defaults: scene.defaults, nextId: scene.nextId });
}
//# sourceMappingURL=scene.js.map