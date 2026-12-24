import type { Point } from './scene.ts';
/** View state mapping world (image) coordinates to screen pixels: screen = world * scale + offset. */
export type View = {
    scale: number;
    offsetX: number;
    offsetY: number;
};
export type Viewport = {
    width: number;
    height: number;
};
/** A pixel box used for both the viewport and the image's natural size. */
export type ViewBounds = {
    viewport: Viewport;
    image: Viewport;
};
export declare const MIN_SCALE = 0.1;
export declare const MAX_SCALE = 8;
/** Identity view for a viewport: the viewport's top-left maps onto the world origin at scale 1. */
export declare function createView(_viewport: Viewport): View;
/** Zoom around a screen point so the world point under it stays pinned, clamped to the image. */
export declare function zoomAt(view: View, screenPoint: Point, factor: number, bounds: ViewBounds): View;
/** Shift the view by screen-space deltas, clamped to the image. */
export declare function pan(view: View, dx: number, dy: number, bounds: ViewBounds): View;
/**
 * Offsets that keep the scaled image inside the viewport, so no drag or zoom can push the
 * picture out of view. An image with no size is left unclamped.
 */
export declare function clampView(view: View, viewport: Viewport, image: Viewport): View;
export declare function screenToWorld(view: View, screenPoint: Point): Point;
export declare function worldToScreen(view: View, point: Point): Point;
/**
 * Pins a world point to the image rectangle `[0, image.width] x [0, image.height]` (the image
 * is drawn at the world origin). Non-finite input collapses to 0 so no NaN can leak into a
 * gesture, and an image with no size pins every point to the origin.
 */
export declare function clampToWorld(point: Point, image: Viewport): Point;
/** Largest scale that still fits a world box inside the viewport, centered. */
export declare function fitView(viewport: Viewport, worldWidth: number, worldHeight: number): View;
