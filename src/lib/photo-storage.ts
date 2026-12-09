import fs from "fs/promises";
import path from "path";
import crypto from "crypto";

const MAX_INLINE_BYTES = 1_500_000; // 1.5MB safety cap for fallback inline data URI on Vercel

/**
 * Saves an uploaded attendance photo across all deployment environments:
 * 1. Supabase Storage (when SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY are configured)
 * 2. Safe base64 data URI fallback when running on Vercel read-only filesystem without cloud bucket
 * 3. Local filesystem UPLOAD_DIR (dev laptop or Linux VPS)
 */
export async function saveAttendancePhoto(
  file: File,
  prefix: "checkin" | "checkout"
): Promise<string> {
  const ext = path.extname(file.name || ".jpg") || ".jpg";
  const safeExt = ext.replace(/[^a-zA-Z0-9.]/g, "").slice(0, 10) || ".jpg";
  const filename = `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}${safeExt}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  const mime = file.type || "image/jpeg";

  const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket = process.env.SUPABASE_STORAGE_BUCKET || "attendance-photos";

  if (supabaseUrl && supabaseKey) {
    const uploadEndpoint = `${supabaseUrl}/storage/v1/object/${bucket}/${filename}`;
    const res = await fetch(uploadEndpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${supabaseKey}`,
        apikey: supabaseKey,
        "Content-Type": mime,
        "x-upsert": "true",
      },
      body: buffer,
    });

    if (res.ok) {
      return `${supabaseUrl}/storage/v1/object/public/${bucket}/${filename}`;
    }
    console.warn(
      `[photo-storage] Supabase upload failed (${res.status}), falling back.`
    );
  }

  // On Vercel serverless, local disk under ./public is read-only (EROFS)
  if (process.env.VERCEL === "1") {
    if (buffer.byteLength <= MAX_INLINE_BYTES) {
      return `data:${mime};base64,${buffer.toString("base64")}`;
    }
    return `inline-oversize:${filename}`;
  }

  const uploadDir = path.resolve(
    process.cwd(),
    process.env.UPLOAD_DIR || "./public/uploads"
  );
  await fs.mkdir(uploadDir, { recursive: true });
  const fullPath = path.join(uploadDir, filename);
  await fs.writeFile(fullPath, buffer);
  return `/uploads/${filename}`;
}
