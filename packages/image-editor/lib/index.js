/** Public API of the standalone editor: pure scene model + drawing tools. */
export { COLOR_PRESETS, DEFAULT_COLOR, DEFAULT_FONT_SIZE, DEFAULT_OPACITY, DEFAULT_WIDTH, FONT_SIZE_PRESETS, GLYPH_WIDTH, HIGHLIGHTER_COLOR, HIGHLIGHTER_OPACITY, HIGHLIGHTER_WIDTH, LEADER_LABEL_GAP, LEADER_SHELF_LENGTH, LINE_HEIGHT, TOOL_DEFAULT_COLORS, TOOL_DEFAULT_WIDTHS, WIDTH_PRESETS, addShape, counterIds, createScene, defaultToolColor, defaultToolWidth, defaultsFor, leaderShelfSpan, removeShape, replaceShape, shapeOf, shapesOf, setDefaults, textExtent, } from "./scene.js";
export { EDITOR_TOOLS, toolRegistry } from "./tools.js";
export { MIN_SHAPE_SIZE, ROTATE_HANDLE_GAP, cursorFor, editEndpoint, handlePoints, localToWorld, moveShape, resizeShape, rotateShape, withFontSize, worldToLocal, } from "./transform.js";
export { hitHandle, hitShape, shapesWithin, topShapeAt } from "./hit.js";
export { createHistory } from "./undo.js";
export { MAX_SCALE, MIN_SCALE, clampView, clampToWorld, createView, fitView, pan, screenToWorld, worldToScreen, zoomAt } from "./view.js";
export { drawScene, resizeCanvas } from "./render.js";
export { renderPng } from "./export.js";
export { attachInput } from "./input.js";
export { mountImageEditor } from "./editor.js";
//# sourceMappingURL=index.js.map