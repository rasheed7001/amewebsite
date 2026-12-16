import "server-only";
import { randomUUID } from "node:crypto";
import { BUSINESS_ID, sb } from "./supabase";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const BUCKET = "media";

const TYPES: Record<string, { ext: string; magic: (b: Buffer) => boolean }> = {
  "image/jpeg": { ext: "jpg", magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  "image/png": { ext: "png", magic: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  "image/webp": { ext: "webp", magic: (b) => b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP" },
};

/** Uploads bytes to the public media bucket and returns the public URL. */
export async function uploadImageBytes(buf: Buffer, contentType: string, ext: string): Promise<string> {
  const path = `${BUSINESS_ID()}/${randomUUID()}.${ext}`;
  const { error } = await sb()
    .storage.from(BUCKET)
    .upload(path, buf, { contentType, cacheControl: "31536000", upsert: false });
  if (error) throw new Error(`Image upload failed: ${error.message}`);
  return sb().storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

/**
 * Saves an uploaded image to Supabase Storage and returns its public URL,
 * or null when no file was chosen. Throws a user-facing message for bad files.
 */
export async function saveImage(file: FormDataEntryValue | null): Promise<string | null> {
  if (!file || typeof file === "string" || file.size === 0) return null;
  if (file.size > MAX_UPLOAD_BYTES) throw new Error("Image is larger than 5 MB.");
  const type = TYPES[file.type];
  const buf = Buffer.from(await file.arrayBuffer());
  if (!type || !type.magic(buf)) throw new Error("Please upload a JPG, PNG or WebP image.");
  return uploadImageBytes(buf, file.type, type.ext);
}

/** Deletes a previously uploaded image (ignores anything that isn't in our bucket). */
export async function removeImage(url: string | null | undefined) {
  const marker = `/storage/v1/object/public/${BUCKET}/`;
  const i = url?.indexOf(marker) ?? -1;
  if (!url || i < 0) return;
  const path = decodeURIComponent(url.slice(i + marker.length));
  if (!path.startsWith(`${BUSINESS_ID()}/`)) return; // never touch another business's files
  await sb().storage.from(BUCKET).remove([path]);
}
