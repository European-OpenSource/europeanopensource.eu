// Geometry and keyboard rules of ImageViewer, free of the DOM; image-viewer.client.ts applies them.
// Scale 1 is the image fitted to the stage; offsets are px from the centred position.

export interface Size {
  w: number;
  h: number;
}

export interface View {
  scale: number;
  x: number;
  y: number;
}

export const FIT: View = { scale: 1, x: 0, y: 0 };
export const MAX_SCALE = 8;
/** Factor of one zoom button or key press. */
export const ZOOM_STEP = 1.5;
/** Scale of a double tap or double click on a fitted image. */
export const TAP_SCALE = 2.5;
const PAN_STEP = 80;
const SWIPE_MIN = 50;

/** Size of `image` fitted whole inside `stage`, never larger than the image itself. */
export function contain(image: Size, stage: Size): Size {
  if (!image.w || !image.h) return stage;
  const fit = Math.min(1, stage.w / image.w, stage.h / image.h);
  return { w: image.w * fit, h: image.h * fit };
}

/** Keeps the scale in range and never lets an edge of the image move inside the stage. */
export function clampView(view: View, content: Size, stage: Size): View {
  const scale = Math.min(MAX_SCALE, Math.max(1, view.scale));
  const clamp = (offset: number, size: number, room: number) => {
    const limit = Math.max(0, (size * scale - room) / 2);
    return Math.min(limit, Math.max(-limit, offset)) || 0;
  };
  return { scale, x: clamp(view.x, content.w, stage.w), y: clamp(view.y, content.h, stage.h) };
}

/** Zooms to `scale` keeping still the point `(px, py)`, measured from the centre of the stage. */
export function zoomAt(
  view: View,
  scale: number,
  content: Size,
  stage: Size,
  px = 0,
  py = 0
): View {
  const next = Math.min(MAX_SCALE, Math.max(1, scale));
  const ratio = next / view.scale;
  const x = px - (px - view.x) * ratio;
  const y = py - (py - view.y) * ratio;
  return clampView({ scale: next, x, y }, content, stage);
}

/** The widest `w` descriptor of a `srcset`, or 0 when it declares none. */
export function largestWidth(srcset: string): number {
  return Math.max(
    0,
    ...[...srcset.matchAll(/\s(\d+)w\s*(?=,|$)/g)].map((match) => Number(match[1]))
  );
}

/** Position in a group of `count`, wrapping at both ends. */
export function wrap(index: number, count: number): number {
  return ((index % count) + count) % count;
}

/** The step a finger movement asks for: leftwards is the next image. */
export function swipeStep(dx: number, dy: number): -1 | 0 | 1 {
  if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) <= Math.abs(dy)) return 0;
  return dx < 0 ? 1 : -1;
}

export type KeyAction =
  | { type: "step"; by: -1 | 1 }
  | { type: "pan"; dx: number; dy: number }
  | { type: "zoom"; factor: number }
  | { type: "fit" };

/** Arrows move through the group while the image is fitted, and move the image once zoomed in. */
export function keyAction(key: string, zoomed: boolean): KeyAction | null {
  if (key === "+" || key === "=") return { type: "zoom", factor: ZOOM_STEP };
  if (key === "-") return { type: "zoom", factor: 1 / ZOOM_STEP };
  if (key === "0") return { type: "fit" };
  if (zoomed) {
    if (key === "ArrowLeft") return { type: "pan", dx: PAN_STEP, dy: 0 };
    if (key === "ArrowRight") return { type: "pan", dx: -PAN_STEP, dy: 0 };
    if (key === "ArrowUp") return { type: "pan", dx: 0, dy: PAN_STEP };
    if (key === "ArrowDown") return { type: "pan", dx: 0, dy: -PAN_STEP };
  }
  if (key === "ArrowLeft") return { type: "step", by: -1 };
  if (key === "ArrowRight") return { type: "step", by: 1 };
  return null;
}
