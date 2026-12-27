// Copies the files pdf.js loads at run time (its worker, fonts, character maps and image decoders) into
// public/pdfjs/<version>/, where components/materials/material-viewer.tsx expects them. Runs after npm install and
// before each build. The version is in the path because pdf.js refuses a worker from another version.
import { cpSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const from = path.join(root, "node_modules/pdfjs-dist");
const { version } = JSON.parse(readFileSync(path.join(from, "package.json"), "utf8"));
const out = path.join(root, "public/pdfjs");

rmSync(out, { recursive: true, force: true });
const to = path.join(out, version);
mkdirSync(to, { recursive: true });
for (const dir of ["cmaps", "standard_fonts", "wasm", "iccs"]) cpSync(path.join(from, dir), path.join(to, dir), { recursive: true });
// The legacy build also runs on older phones.
cpSync(path.join(from, "legacy/build/pdf.worker.min.mjs"), path.join(to, "pdf.worker.min.mjs"));
