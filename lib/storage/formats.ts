/**
 * Which files can be uploaded where, and the messages that say so. Shared by the upload fields and the server checks,
 * so what staff are told always matches what is accepted. No server-only imports here.
 */
export const FILE_EXTS = ["pdf", "doc", "docx", "ppt", "pptx", "xls", "xlsx", "jpg", "png", "webp", "txt", "zip", "mp4", "mov", "webm"] as const;
export type FileExt = (typeof FILE_EXTS)[number];

const OOXML = "application/vnd.openxmlformats-officedocument";
export const CONTENT_TYPES: Record<FileExt, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: `${OOXML}.wordprocessingml.document`,
  ppt: "application/vnd.ms-powerpoint",
  pptx: `${OOXML}.presentationml.presentation`,
  xls: "application/vnd.ms-excel",
  xlsx: `${OOXML}.spreadsheetml.sheet`,
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  txt: "text/plain",
  zip: "application/zip",
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
};

export const UPLOAD_PURPOSES = ["material", "lecture"] as const;
export type UploadPurpose = (typeof UPLOAD_PURPOSES)[number];

const MB = 1024 * 1024;
export const MAX_MATERIAL_BYTES = 50 * MB;
/** One presigned PUT (R2 allows up to 5 GB). An hour of 720p screen recording is usually 300–600 MB. */
export const MAX_VIDEO_BYTES = 2 * 1024 * MB;

export const UPLOAD_RULES: Record<UploadPurpose, { exts: readonly FileExt[]; max: number; allowed: string }> = {
  // Only what the on-site viewer can show: students read material on the website and can't download it.
  material: {
    exts: ["pdf", "jpg", "png", "webp", "txt"],
    max: MAX_MATERIAL_BYTES,
    allowed: "Allowed for study material: PDF, JPG, PNG, WebP or TXT, up to 50 MB. Save Word, PowerPoint and Excel files as PDF first.",
  },
  lecture: { exts: ["mp4", "mov", "webm"], max: MAX_VIDEO_BYTES, allowed: "Allowed for lectures: MP4, MOV or WebM, up to 2 GB." },
};

export const MAX_IMAGE_BYTES = 4 * MB;
export const IMAGE_TYPES: readonly string[] = ["image/jpeg", "image/png", "image/webp"];
export const IMAGES_ALLOWED = "Allowed for images: JPG, PNG or WebP, up to 4 MB.";

const MKV = "MKV videos don't play on many phones and browsers. In OBS, choose File, then Remux Recordings, to turn it into an MP4, and upload that.";

/** The file's type going by its name; null if it is one the site has never stored. */
export function fileExt(fileName: string): FileExt | null {
  const raw = /\.([a-z0-9]+)$/.exec(fileName.trim().toLowerCase())?.[1];
  const ext = raw === "jpeg" ? "jpg" : raw;
  return FILE_EXTS.find((e) => e === ext) ?? null;
}

/** The file's type for this kind of upload, going by its name; null if it isn't allowed there. */
export function uploadExt(purpose: UploadPurpose, fileName: string): FileExt | null {
  const ext = fileExt(fileName);
  return ext && UPLOAD_RULES[purpose].exts.includes(ext) ? ext : null;
}

export type ViewKind = "pdf" | "image" | "text";
/** How the on-site viewer shows a study material; null for older Word, PowerPoint, Excel and ZIP uploads, which it can't. */
export function viewKind(fileName: string): ViewKind | null {
  const ext = uploadExt("material", fileName);
  if (!ext) return null;
  return ext === "pdf" ? "pdf" : ext === "txt" ? "text" : "image";
}
/** The same test as viewKind() !== null, for database queries. */
export const VIEWABLE_NAME_RE = /\.(pdf|jpe?g|png|webp|txt)\s*$/i;

export function wrongTypeMessage(purpose: UploadPurpose, fileName: string): string {
  const { allowed } = UPLOAD_RULES[purpose];
  return `${purpose === "lecture" && /\.mkv$/i.test(fileName.trim()) ? MKV : "This type of file can't be uploaded here."} ${allowed}`;
}

export const tooBigMessage = (purpose: UploadPurpose) =>
  `This file is too big. ${UPLOAD_RULES[purpose].allowed}${purpose === "lecture" ? " Record at 720p, or split long lectures into parts." : ""}`;

/** The contents don't match the name, for example a file that was only renamed. */
export const invalidFileMessage = (purpose: UploadPurpose) =>
  `This file is damaged, or was renamed from another type. ${UPLOAD_RULES[purpose].allowed}`;

/** Why this file can't be uploaded, or null if it looks fine. */
export function uploadProblem(purpose: UploadPurpose, file: { name: string; size: number }): string | null {
  if (!uploadExt(purpose, file.name)) return wrongTypeMessage(purpose, file.name);
  if (file.size === 0) return `This file is empty. ${UPLOAD_RULES[purpose].allowed}`;
  return file.size > UPLOAD_RULES[purpose].max ? tooBigMessage(purpose) : null;
}

export function imageProblem(file: { type: string; size: number }): string | null {
  if (!IMAGE_TYPES.includes(file.type)) return `This type of file can't be used as an image. ${IMAGES_ALLOWED}`;
  return file.size > MAX_IMAGE_BYTES ? `This image is too big. ${IMAGES_ALLOWED}` : null;
}

/** The accept attribute of an upload field. */
export const acceptFor = (purpose: UploadPurpose) =>
  [...UPLOAD_RULES[purpose].exts, ...(purpose === "material" ? ["jpeg"] : [])].map((e) => `.${e}`).join(",");

const FORMAT_LABELS: Partial<Record<FileExt, string>> = { doc: "Word", docx: "Word", ppt: "PowerPoint", pptx: "PowerPoint", xls: "Excel", xlsx: "Excel", webp: "WebP" };
/** "PDF", "Word", "JPG"… for a study material's file name. */
export function formatLabel(fileName: string): string {
  const ext = fileExt(fileName);
  return ext ? (FORMAT_LABELS[ext] ?? ext.toUpperCase()) : "File";
}
