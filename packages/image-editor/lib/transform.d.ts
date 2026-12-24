import type { ArrowShape, LeaderShape, Point, Shape, SpeechShape, TextShape, Transform } from './scene.ts';
/** Selection handles: eight bbox handles, a center square and the rotate handle above the top edge; arrows and callouts carry endpoint marks instead. */
export type HandleId = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'rotate' | 'end-start' | 'end-end' | 'center';
export type Handle = {
    id: HandleId;
    point: Point;
};
/** The eight bbox handles a resize gesture can grab; `rotate`, `center` and the endpoint marks are not resize handles. */
export type ResizeHandle = Exclude<HandleId, 'rotate' | 'end-start' | 'end-end' | 'center'>;
/** Which payload endpoint an endpoint drag moves: `from` for a start drag, `to` for an end drag. */
export type EndpointEnd = 'start' | 'end';
/** Smallest bbox size; a resized shape must never degenerate to zero. */
export declare const MIN_SHAPE_SIZE = 4;
/** Distance from the top edge center to the rotate handle, in bbox-local units. */
export declare const ROTATE_HANDLE_GAP = 24;
/**
 * Maps bbox-local payload coordinates into image space. Rotation is about the
 * bbox center, so the origin offset is folded in before the rotation.
 */
export declare function localToWorld(transform: Transform, point: Point): Point;
/** Inverse of `localToWorld`: a world point expressed in bbox-local payload coordinates. */
export declare function worldToLocal(transform: Transform, point: Point): Point;
export declare function moveShape(shape: Shape, dx: number, dy: number): Shape;
/**
 * Stretches the bbox along its own axes and keeps the bbox point *opposite* the
 * grabbed handle — the corner or edge center the drag does not touch — at the
 * world position it had before the resize. `worldDelta` is image-space, so it is
 * rotated into local axes first — otherwise dragging a handle of a rotated shape
 * would stretch the wrong axis, and without the pinned opposite point a rotated
 * shape would slide as it resized. The payload stays untouched: the renderer
 * scales it through the transform. Text is the exception — it has no stretched
 * glyphs, so the dragged axis drives the font size instead, and the bbox scaled
 * by that ratio is pinned the same way.
 */
export declare function resizeShape(shape: Shape, handle: ResizeHandle, worldDelta: Point): Shape;
/**
 * Text or balloon re-set to a new font size: the bbox follows the new text extent. A label
 * keeps its origin; a balloon keeps its *tip* in image space, so the box grows around the
 * tip instead of sliding. `resizeShape` re-pins the anchor afterwards.
 */
export declare function withFontSize(shape: TextShape | SpeechShape, fontSize: number): TextShape | SpeechShape;
export declare function rotateShape(shape: Shape, angleDelta: number): Shape;
/** The eight bbox handles, a center square and the rotate handle, in world space; arrows and callouts get endpoint marks instead. */
export declare function handlePoints(shape: Shape, rotateGap: number): Handle[];
/** Hover cursor for a handle id, fed to the canvas by the input layer: slots grab, axes resize along their own axis, the center moves the shape, rotate an inline SVG grab cursor. */
export declare function cursorFor(handleId: HandleId): string;
/**
 * Drags one endpoint of an arrow or callout onto `worldPoint`, exactly. The untouched end keeps
 * the world position it had before the drag — read through the current transform, so a rotated
 * shape stays anchored where it was drawn — and the bbox is re-normalized over both ends:
 * axis-aligned, rotation reset to 0, payload locals re-derived from the new origin. Deliberately
 * no MIN_SHAPE_SIZE clamp: dragging an end onto the other end collapses the span to zero, which
 * both kinds draw and hit as a dot.
 */
export declare function editEndpoint(shape: ArrowShape | LeaderShape, end: EndpointEnd, worldPoint: Point): ArrowShape | LeaderShape;
