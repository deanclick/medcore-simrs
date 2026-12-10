import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";

/** Folder penyimpanan berkas pasien. Bisa diganti lewat UPLOAD_DIR di .env. */
export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, "..", "..", "uploads"));
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB per berkas

const ALLOWED: Record<string, { ext: string; magic: (b: Buffer) => boolean }> = {
  "image/jpeg": { ext: "jpg", magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  "image/png": { ext: "png", magic: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  "image/webp": { ext: "webp", magic: (b) => b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP" },
  "application/pdf": { ext: "pdf", magic: (b) => b.subarray(0, 5).toString("ascii") === "%PDF-" },
};

export class UploadError extends Error {}

/**
 * Menyimpan berkas dari data base64 (dikirim klien sebagai JSON) ke disk.
 * Isi file dicek berdasarkan "magic bytes", bukan hanya ekstensi/nama, supaya file berbahaya yang diganti namanya ditolak.
 * Mengembalikan path relatif terhadap UPLOAD_DIR.
 */
export function saveBase64File(patientId: string, mimeType: string, base64: string) {
  const rule = ALLOWED[mimeType];
  if (!rule) throw new UploadError("Jenis berkas tidak didukung. Gunakan JPG, PNG, WEBP, atau PDF.");
  const clean = base64.includes(",") ? base64.slice(base64.indexOf(",") + 1) : base64;
  const buf = Buffer.from(clean, "base64");
  if (buf.length === 0) throw new UploadError("Berkas kosong.");
  if (buf.length > MAX_UPLOAD_BYTES) throw new UploadError("Ukuran berkas maksimal 10 MB.");
  if (!rule.magic(buf)) throw new UploadError("Isi berkas tidak sesuai jenisnya.");

  const rel = path.join("patients", patientId.replace(/[^a-zA-Z0-9-]/g, ""), `${randomUUID()}.${rule.ext}`);
  const abs = path.join(UPLOAD_DIR, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, buf);
  return { storagePath: rel.split(path.sep).join("/"), sizeBytes: buf.length };
}

/** Path absolut sebuah berkas; menolak path yang keluar dari UPLOAD_DIR. */
export function absolutePath(storagePath: string) {
  const abs = path.resolve(UPLOAD_DIR, storagePath);
  if (!abs.startsWith(UPLOAD_DIR + path.sep)) throw new UploadError("Lokasi berkas tidak valid.");
  return abs;
}

/** Nama file aman untuk header Content-Disposition. */
export function safeDownloadName(name: string) {
  return name.replace(/[^\w.\- ]+/g, "_").slice(0, 120) || "berkas";
}
