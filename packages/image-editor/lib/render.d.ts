import type { Scene, Transform } from './scene.ts';
import type { View } from './view.ts';
/** Anything `ctx.drawImage` accepts: the loaded `<img>`, an OffscreenCanvas, another canvas. */
export type ImageSource = CanvasImageSource;
export declare const OVERLAY_COLOR = "#5B6268";
export declare const HANDLE_COLOR = "#1A1A1A";
/**
 * Draws the base image and every shape through `view`, plus the selection
 * overlay and — while a rubber band drag is running — the band itself. Every
 * selected shape gets a dashed bbox; resize, center and rotate handles appear only for a
 * lone selection, because handles on several shapes would fight each other.
 * The outline and band are stroked in `selectionColor` so the highlight follows
 * the active tool's color; the handle marks stay in `HANDLE_COLOR` with a white
 * ring for contrast against any outline color.
 * The caller owns the canvas transform: apply the DPR transform before
 * this call (`ctx.setTransform(dpr, 0, 0, dpr, 0, 0)`) and the view is composed
 * on top of it in CSS pixels.
 *
 * Returns a new scene when the renderer measures text wider/narrower than the
 * tool's estimate, otherwise null. The caller adopts the returned scene without
 * pushing it to history — measurement is a correction, not an edit.
 */
export declare function drawScene(ctx: CanvasRenderingContext2D, scene: Scene, image: ImageSource, view: View, selectedIds?: readonly string[], marquee?: Transform, selectionColor?: string): Scene | null;
/** DPR-aware canvas sizing: backing store in device pixels, layout in CSS pixels. */
export declare function resizeCanvas(canvas: HTMLCanvasElement, cssWidth: number, cssHeight: number, dpr: number): void;
