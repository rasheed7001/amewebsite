import "server-only";
import { randomUUID } from "node:crypto";
import { unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { UPLOAD_DIR } from "./db";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

const TYPES: Record<string, { ext: string; magic: (b: Buffer) => boolean }> = {
  "image/jpeg": { ext: "jpg", magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  "image/png": { ext: "png", magic: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  "image/webp": { ext: "webp", magic: (b) => b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP" },
};

export const MIME_BY_EXT: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

/** File names we create: uuid.ext — anything else is rejected when serving. */
export const SAFE_NAME = /^[0-9a-f-]{36}\.(jpg|png|webp)$/;

/**
 * Saves an uploaded image and returns its public URL, or null when no file was chosen.
 * Throws a user-facing message for bad files.
 */
export async function saveImage(file: FormDataEntryValue | null): Promise<string | null> {
  if (!file || typeof file === "string" || file.size === 0) return null;
  if (file.size > MAX_UPLOAD_BYTES) throw new Error("Image is larger than 5 MB.");
  const type = TYPES[file.type];
  const buf = Buffer.from(await file.arrayBuffer());
  if (!type || !type.magic(buf)) throw new Error("Please upload a JPG, PNG or WebP image.");
  const name = `${randomUUID()}.${type.ext}`;
  await writeFile(path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, name), buf);
  return `/media/${name}`;
}

/** Deletes a previously uploaded image (ignores anything that isn't ours). */
export async function removeImage(url: string | null | undefined) {
  const name = url?.startsWith("/media/") ? url.slice(7) : null;
  if (name && SAFE_NAME.test(name)) await unlink(path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, name)).catch(() => {});
}
