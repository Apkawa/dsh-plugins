import type { EditorTool, Transform } from './scene.ts';
export interface ImageEditorOptions {
    image: Blob;
    onSave(blob: Blob): void;
    onCancel(): void;
}
export interface ImageEditorController {
    setTool(tool: EditorTool): void;
    setColor(hex: string): void;
    setWidth(px: number): void;
    undo(): void;
    exportPng(): Promise<Blob>;
    dispose(): void;
    /** Debug snapshot for the dev page's `window.__editorState`; not part of the mount contract. */
    debugState(): EditorDebugState;
}
export type EditorDebugState = {
    tool: EditorTool | null;
    color: string;
    width: number;
    shapeCount: number;
    /** First selected id, or null when nothing is selected. */
    selectedId: string | null;
    selectedIds: readonly string[];
    scale: number;
    offsetX: number;
    offsetY: number;
    transforms: readonly Transform[];
    /** Shape kinds in stacking order — what the scene holds, alongside `transforms`. */
    kinds: readonly EditorTool[];
    /** Text labels — plain ones, balloon texts and callout texts — in stacking order, each with the font size it is drawn at. */
    texts: readonly {
        text: string;
        fontSize: number;
    }[];
};
/** Mounts the editor into `container` and returns the controller. */
export declare function mountImageEditor(container: HTMLElement, options: ImageEditorOptions): ImageEditorController;
