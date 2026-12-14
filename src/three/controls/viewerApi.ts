/**
 * A tiny bridge between normal React UI (buttons outside the 3D canvas) and
 * things that live inside the canvas (camera controls, renderer).
 * Components inside the canvas register functions here; toolbar buttons call them.
 */
export interface ViewerApi {
  zoom: (factor: number) => void;
  /** Returns a JPEG/PNG data-URL of the current 3D view. */
  screenshot: (opts?: { width?: number; type?: 'image/png' | 'image/jpeg'; quality?: number }) => string | null;
  /** Returns the wardrobe group for exporting as GLB. */
  getModelRoot: () => import('three').Object3D | null;
}

const noop: ViewerApi = {
  zoom: () => undefined,
  screenshot: () => null,
  getModelRoot: () => null,
};

export const viewerApi: ViewerApi = { ...noop };

export function registerViewerApi(part: Partial<ViewerApi>) {
  Object.assign(viewerApi, part);
}
