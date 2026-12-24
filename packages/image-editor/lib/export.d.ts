import type { Scene } from './scene.ts';
/**
 * Exports the annotated image at its natural size: a canvas kept out of the DOM
 * with a view that fits exactly (scale 1, offset 0), independent of live zoom/pan.
 * `toBlob` on an HTMLCanvasElement is the encoding path the browser type libs
 * expose; an OffscreenCanvas would need extra plumbing for the same result.
 */
export declare function renderPng(image: HTMLImageElement, scene: Scene): Promise<Blob>;
