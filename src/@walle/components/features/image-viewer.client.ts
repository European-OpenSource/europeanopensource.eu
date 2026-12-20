// Behaviour of ImageViewer.astro: triggers, loading, zoom, pan and swipe. One module instance
// serves every viewer of the page, and only one dialog is open at a time.
import {
  FIT,
  TAP_SCALE,
  ZOOM_STEP,
  clampView,
  contain,
  keyAction,
  largestWidth,
  swipeStep,
  wrap,
  zoomAt,
  type View,
} from "./image-viewer";

let items: HTMLElement[] = [];
let index = 0;
let opener: HTMLElement | null = null;
let view: View = FIT;
let request = 0;

const part = <T extends HTMLElement = HTMLElement>(dialog: HTMLElement, name: string) =>
  dialog.querySelector<T>(`.image-viewer__${name}`)!;

const viewerOf = (group: string) =>
  document.querySelector<HTMLDialogElement>(
    `dialog[data-component='ImageViewer'][data-group="${CSS.escape(group)}"]`
  );

const sourceOf = (item: HTMLElement) => {
  const thumb = item.querySelector("img");
  return (
    item.dataset.viewerSrc ?? item.getAttribute("href") ?? thumb?.currentSrc ?? thumb?.src ?? ""
  );
};

/**
 * Points `img` at the file of a trigger. With `data-viewer-srcset` the browser picks the candidate
 * for the full window, and `src` is the fallback.
 */
const load = (img: HTMLImageElement, item: HTMLElement) => {
  const srcset = item.dataset.viewerSrcset;
  img.removeAttribute("srcset");
  img.removeAttribute("sizes");
  if (srcset) {
    img.sizes = "100vw";
    img.srcset = srcset;
  }
  img.src = sourceOf(item);
};

/** Loads and decodes off screen; resolves for a broken image too. */
const decoded = (item: HTMLElement) => {
  const image = new Image();
  load(image, item);
  return image.decode().catch(() => undefined);
};

function sizes(dialog: HTMLElement) {
  const stage = part(dialog, "stage");
  const img = part(dialog, "img");
  return {
    room: { w: stage.clientWidth, h: stage.clientHeight },
    content: { w: img.offsetWidth, h: img.offsetHeight },
  };
}

/** Zooming past what the chosen `srcset` candidate covers asks the browser for a larger one. */
function sharpen(img: HTMLImageElement) {
  if (!img.srcset || view.scale <= 1) return;
  const needed = Math.ceil(img.offsetWidth * view.scale);
  // "100vw" until a zoom set a length in px.
  const current = img.sizes.endsWith("px") ? parseFloat(img.sizes) : window.innerWidth;
  if (needed > current) img.sizes = `${needed}px`;
}

function apply(dialog: HTMLElement, next: View) {
  view = next;
  const img = part<HTMLImageElement>(dialog, "img");
  img.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.scale})`;
  dialog.toggleAttribute("data-zoomed", view.scale > 1);
  sharpen(img);
}

/**
 * Sizes the image box to the picture: whole inside the stage and not larger than its pixels. With a
 * `srcset`, `naturalWidth` follows `sizes`, so the widest descriptor gives the real width.
 */
function layout(dialog: HTMLElement) {
  const img = part<HTMLImageElement>(dialog, "img");
  if (!img.naturalWidth) return;
  const width = largestWidth(img.srcset) || img.naturalWidth;
  const box = contain(
    { w: width, h: (width * img.naturalHeight) / img.naturalWidth },
    sizes(dialog).room
  );
  img.style.setProperty("--_image-viewer-w", `${box.w}px`);
  img.style.setProperty("--_image-viewer-h", `${box.h}px`);
}

/** Zooms around a pointer position, or around the centre of the stage. */
function zoom(dialog: HTMLElement, scale: number, at?: { clientX: number; clientY: number }) {
  const { content, room } = sizes(dialog);
  const box = part(dialog, "stage").getBoundingClientRect();
  const px = at ? at.clientX - box.left - box.width / 2 : 0;
  const py = at ? at.clientY - box.top - box.height / 2 : 0;
  apply(dialog, zoomAt(view, scale, content, room, px, py));
}

function pan(dialog: HTMLElement, dx: number, dy: number) {
  const { content, room } = sizes(dialog);
  apply(dialog, clampView({ ...view, x: view.x + dx, y: view.y + dy }, content, room));
}

function paint(dialog: HTMLDialogElement, item: HTMLElement) {
  const img = part<HTMLImageElement>(dialog, "img");
  load(img, item);
  img.alt = item.querySelector("img")?.alt ?? "";
  part(dialog, "title").textContent = item.dataset.viewerTitle ?? "";
  part(dialog, "text").textContent = item.dataset.viewerCaption ?? "";
  part(dialog, "position").textContent = dialog.dataset
    .positionLabel!.replace("{i}", String(items.indexOf(item) + 1))
    .replace("{n}", String(items.length));
  apply(dialog, FIT);
}

/** The image on screen stays until the next one is decoded; the neighbours are loaded ahead. */
async function show(dialog: HTMLDialogElement, to: number) {
  index = wrap(to, items.length);
  const item = items[index]!;
  const current = ++request;
  if (dialog.open) await decoded(item);
  // A later step overtook this one.
  if (current !== request) return;
  paint(dialog, item);
  for (const by of [1, -1]) void decoded(items[wrap(index + by, items.length)]!);
}

const step = (dialog: HTMLDialogElement, by: number) => {
  if (items.length > 1) void show(dialog, index + by);
};

function bindGestures(dialog: HTMLDialogElement) {
  const stage = part(dialog, "stage");
  const points = new Map<number, PointerEvent>();
  let start: PointerEvent | null = null;
  let lastTap: PointerEvent | null = null;
  let pinched = false;

  const spread = () => {
    const [a, b] = [...points.values()];
    return Math.hypot(a!.clientX - b!.clientX, a!.clientY - b!.clientY);
  };

  stage.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      zoom(dialog, view.scale * Math.exp(-event.deltaY * 0.002), event);
    },
    { passive: false }
  );

  stage.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    stage.setPointerCapture(event.pointerId);
    points.set(event.pointerId, event);
    if (points.size === 1) {
      start = event;
      pinched = false;
    } else pinched = true;
  });

  stage.addEventListener("pointermove", (event) => {
    const last = points.get(event.pointerId);
    if (!last) return;
    const before = points.size === 2 ? spread() : 0;
    points.set(event.pointerId, event);
    if (points.size === 1) {
      pan(dialog, event.clientX - last.clientX, event.clientY - last.clientY);
    } else if (before) {
      const [a, b] = [...points.values()];
      zoom(dialog, (view.scale * spread()) / before, {
        clientX: (a!.clientX + b!.clientX) / 2,
        clientY: (a!.clientY + b!.clientY) / 2,
      });
    }
  });

  const lift = (event: PointerEvent) => {
    if (!points.delete(event.pointerId) || points.size || pinched || !start) return;
    if (event.type === "pointercancel") return;
    const dx = event.clientX - start.clientX;
    const dy = event.clientY - start.clientY;
    if (Math.hypot(dx, dy) < 10) {
      // Double tap and double click, counted here: `dblclick` is not reliable on touch.
      const double =
        lastTap &&
        event.timeStamp - lastTap.timeStamp < 350 &&
        Math.hypot(event.clientX - lastTap.clientX, event.clientY - lastTap.clientY) < 30;
      lastTap = double ? null : event;
      if (double) zoom(dialog, view.scale > 1 ? 1 : TAP_SCALE, event);
    } else if (event.pointerType !== "mouse" && view.scale === 1) {
      step(dialog, swipeStep(dx, dy));
    }
  };
  stage.addEventListener("pointerup", lift);
  stage.addEventListener("pointercancel", lift);
}

function bind(dialog: HTMLDialogElement) {
  if (dialog.dataset.ready) return;
  dialog.dataset.ready = "true";

  dialog.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>("button");
    if (!button) return;
    const { viewerStep, viewerZoom } = button.dataset;
    if (viewerStep) step(dialog, Number(viewerStep));
    else if (viewerZoom) zoom(dialog, view.scale * ZOOM_STEP ** Number(viewerZoom));
    else dialog.close();
  });

  dialog.addEventListener("keydown", (event) => {
    // Left to the browser: its own zoom and history shortcuts.
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const action = keyAction(event.key, view.scale > 1);
    if (!action) return;
    event.preventDefault();
    if (action.type === "step") step(dialog, action.by);
    else if (action.type === "pan") pan(dialog, action.dx, action.dy);
    else zoom(dialog, action.type === "fit" ? 1 : view.scale * action.factor);
  });

  dialog.addEventListener("close", () => {
    request++;
    const img = part(dialog, "img");
    for (const name of ["src", "srcset", "sizes", "style"]) img.removeAttribute(name);
    opener?.focus();
  });

  bindGestures(dialog);
  part(dialog, "img").addEventListener("load", () => {
    layout(dialog);
    pan(dialog, 0, 0);
  });
  // A rotated or resized window starts again from the fitted image.
  new ResizeObserver(() => {
    if (!dialog.open) return;
    layout(dialog);
    apply(dialog, FIT);
  }).observe(part(dialog, "stage"));
}

// Delegated on document, so it survives view transitions and later-added images. Capture
// phase: ClientRouter listens on the bubble phase and would navigate to the link first.
document.addEventListener(
  "click",
  (event) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const trigger = (event.target as Element).closest<HTMLElement>("[data-viewer]");
    const dialog = trigger && viewerOf(trigger.dataset.viewer!);
    if (!dialog) return;
    event.preventDefault();
    bind(dialog);
    const order = (el: HTMLElement) => Number(el.dataset.viewerOrder ?? 0);
    items = [
      ...document.querySelectorAll<HTMLElement>(
        `[data-viewer="${CSS.escape(trigger.dataset.viewer!)}"]`
      ),
    ]
      .filter((el) => el.getClientRects().length > 0)
      .sort((a, b) => order(a) - order(b));
    opener = trigger;
    dialog
      .querySelectorAll<HTMLElement>("[data-viewer-step]")
      .forEach((button) => (button.hidden = items.length < 2));
    void show(dialog, items.indexOf(trigger));
    dialog.showModal();
  },
  true
);
