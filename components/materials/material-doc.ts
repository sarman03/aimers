import type { ViewKind } from "@/lib/storage/formats";

/** A PDF or picture as a list of pages that can be drawn on a canvas. */
export type PagedDoc = {
  pages: number;
  /** The first page's height ÷ width: a good guess for pages not drawn yet. */
  ratio: number;
  /** Draws page n (from 1), about `width` device pixels wide. */
  draw(n: number, width: number, signal: AbortSignal): Promise<HTMLCanvasElement>;
  close(): void;
};
export type LoadedMaterial = { kind: "pages"; doc: PagedDoc } | { kind: "text"; text: string };

/** Shown to the student as it is. */
export class ViewError extends Error {}

/** iPhones refuse canvases much larger than this. */
const MAX_CANVAS_AREA = 16_000_000;

function newCanvas(width: number, ratio: number): HTMLCanvasElement {
  const w = Math.min(width, Math.sqrt(MAX_CANVAS_AREA / ratio));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(w));
  canvas.height = Math.max(1, Math.floor(w * ratio));
  return canvas;
}

async function openPdf(data: ArrayBuffer): Promise<PagedDoc> {
  // The legacy build also runs on older phones. Its other files are put there by scripts/copy-pdfjs.mjs.
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const base = `/pdfjs/${pdfjs.version}`;
  pdfjs.GlobalWorkerOptions.workerSrc = `${base}/pdf.worker.min.mjs`;
  const task = pdfjs.getDocument({
    data: new Uint8Array(data),
    cMapUrl: `${base}/cmaps/`,
    standardFontDataUrl: `${base}/standard_fonts/`,
    wasmUrl: `${base}/wasm/`,
    iccUrl: `${base}/iccs/`,
  });
  try {
    const pdf = await task.promise;
    const first = (await pdf.getPage(1)).getViewport({ scale: 1 });
    return {
      pages: pdf.numPages,
      ratio: first.height / first.width,
      async draw(n, width, signal) {
        const page = await pdf.getPage(n);
        signal.throwIfAborted();
        const size = page.getViewport({ scale: 1 });
        const canvas = newCanvas(width, size.height / size.width);
        const render = page.render({ canvas, viewport: page.getViewport({ scale: canvas.width / size.width }) });
        const cancel = () => render.cancel();
        signal.addEventListener("abort", cancel);
        try {
          await render.promise;
        } finally {
          signal.removeEventListener("abort", cancel);
        }
        return canvas;
      },
      close: () => void task.destroy(),
    };
  } catch (err) {
    void task.destroy();
    const name = err instanceof Error ? err.name : "";
    if (name === "PasswordException") throw new ViewError("This PDF is locked with a password, so it can't be shown. Please tell your teacher.");
    if (name === "InvalidPDFException") throw new ViewError("This PDF is damaged, so it can't be shown. Please tell your teacher.");
    throw err;
  }
}

async function openImage(data: ArrayBuffer): Promise<PagedDoc> {
  let image: ImageBitmap;
  try {
    image = await createImageBitmap(new Blob([data]));
  } catch {
    throw new ViewError("This picture is damaged, so it can't be shown. Please tell your teacher.");
  }
  const ratio = image.height / image.width;
  return {
    pages: 1,
    ratio,
    async draw(_n, width) {
      const canvas = newCanvas(width, ratio);
      canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas;
    },
    close: () => image.close(),
  };
}

function decodeText(data: ArrayBuffer): string {
  const [a, b] = new Uint8Array(data);
  return new TextDecoder(a === 0xff && b === 0xfe ? "utf-16le" : a === 0xfe && b === 0xff ? "utf-16be" : "utf-8").decode(data);
}

/** Asks the server for access, then fetches the file into memory. */
export async function loadMaterial(id: string, signal: AbortSignal): Promise<LoadedMaterial> {
  const res = await fetch(`/api/materials/${id}/view`, { cache: "no-store", signal });
  const link = (await res.json()) as { url?: string; kind?: ViewKind; error?: string };
  if (!res.ok || !link.url) throw new ViewError(link.error ?? "This material can't be opened right now.");
  const file = await fetch(link.url, { cache: "no-store", referrerPolicy: "no-referrer", signal });
  if (!file.ok) throw new Error(`Storage answered ${file.status}`);
  const data = await file.arrayBuffer();
  if (link.kind === "text") return { kind: "text", text: decodeText(data) };
  return { kind: "pages", doc: link.kind === "pdf" ? await openPdf(data) : await openImage(data) };
}

const ANGLE = -Math.PI / 7;

/** Repeats the reader's details across the page itself, so they stay in any screenshot and can't be switched off. */
export function stampWatermark(canvas: HTMLCanvasElement, lines: string[]): void {
  const ctx = canvas.getContext("2d")!;
  const font = Math.max(12, canvas.width / 48);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.font = `600 ${font}px sans-serif`;
  ctx.textAlign = "center";
  // Grey with a light edge shows on white paper and on dark pictures alike.
  ctx.fillStyle = "rgb(40 50 80 / 0.17)";
  ctx.strokeStyle = "rgb(255 255 255 / 0.12)";
  ctx.lineWidth = font / 10;
  const stepX = Math.max(...lines.map((l) => ctx.measureText(l).width)) + font * 4;
  const stepY = font * 9;
  const reach = Math.hypot(canvas.width, canvas.height) / 2;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(ANGLE);
  for (let row = -Math.ceil(reach / stepY); row * stepY <= reach; row++) {
    for (let x = -Math.ceil(reach / stepX) * stepX + (row % 2 ? stepX / 2 : 0); x <= reach + stepX; x += stepX) {
      lines.forEach((l, i) => {
        ctx.strokeText(l, x, row * stepY + i * font * 1.3);
        ctx.fillText(l, x, row * stepY + i * font * 1.3);
      });
    }
  }
  ctx.restore();
}
