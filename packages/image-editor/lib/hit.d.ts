import type { HandleId } from './transform.ts';
import type { EditorTool, Point, Shape, Transform } from './scene.ts';
export type ShapeHit = {
    id: string;
    kind: EditorTool;
};
/**
 * Hit test in bbox-local space: the world point is inverse-rotated first, so a
 * rotated shape is tested against its own unrotated geometry. `tolerance` is
 * what keeps zero-size shapes selectable.
 */
export declare function hitShape(shape: Shape, worldPoint: Point, tolerance: number): ShapeHit | null;
/** Nearest handle within `radius`, so overlapping handles resolve to one hit. */
export declare function hitHandle(shape: Shape, worldPoint: Point, radius: number): HandleId | null;
/** Topmost = last in the scene array. */
export declare function topShapeAt(shapes: readonly Shape[], worldPoint: Point, tolerance: number): ShapeHit | null;
/**
 * Shapes a rubber band catches: intersection of axis-aligned boxes, touching edges
 * count. A rotated shape contributes the box of its rotated corners, so the rule is
 * conservative for tilted strokes — the band catches the footprint, not the stroke.
 */
export declare function shapesWithin(shapes: readonly Shape[], rect: Transform): Shape[];
