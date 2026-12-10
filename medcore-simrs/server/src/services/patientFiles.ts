import fs from "fs";
import { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { absolutePath, safeDownloadName, saveBase64File, UploadError } from "../lib/files";
import { writeAudit } from "./audit";

// ── Kontak keluarga ─────────────────────────────────────────
export const contactSchema = z.object({
  name: z.string().trim().min(2, "Nama kontak minimal 2 karakter.").max(120),
  relationship: z.string().trim().min(1, "Pilih hubungan keluarga.").max(60),
  phone: z.string().trim().regex(/^[0-9+\-\s]{8,20}$/, "Nomor telepon kontak tidak valid."),
  address: z.string().trim().max(500).optional().or(z.literal("")),
  isEmergency: z.boolean().optional(),
  notes: z.string().trim().max(300).optional().or(z.literal("")),
});
export type ContactInput = z.infer<typeof contactSchema>;

export const listContacts = (patientId: string) =>
  prisma.patientContact.findMany({ where: { patientId }, orderBy: [{ isEmergency: "desc" }, { createdAt: "asc" }] });

/** Simpan kontak (baru kalau contactId kosong). Hanya satu kontak darurat utama per pasien. */
export async function upsertContact(patientId: string, data: ContactInput, contactId?: string) {
  return prisma.$transaction(async (tx) => {
    const total = await tx.patientContact.count({ where: { patientId } });
    // Kontak pertama otomatis jadi kontak darurat utama.
    const isEmergency = data.isEmergency ?? (total === 0 && !contactId);
    if (isEmergency) await tx.patientContact.updateMany({ where: { patientId, isEmergency: true, ...(contactId ? { id: { not: contactId } } : {}) }, data: { isEmergency: false } });
    const payload = { name: data.name, relationship: data.relationship, phone: data.phone, address: data.address || null, notes: data.notes || null, isEmergency };
    if (contactId) {
      const found = await tx.patientContact.findFirst({ where: { id: contactId, patientId } });
      if (!found) return null;
      return tx.patientContact.update({ where: { id: contactId }, data: payload });
    }
    return tx.patientContact.create({ data: { patientId, ...payload } });
  });
}

export async function deleteContact(patientId: string, contactId: string) {
  const res = await prisma.patientContact.deleteMany({ where: { id: contactId, patientId } });
  return res.count > 0;
}

// ── Berkas pasien ───────────────────────────────────────────
export const documentSchema = z.object({
  category: z.string().trim().min(1, "Pilih kategori berkas.").max(80),
  title: z.string().trim().max(150).optional().or(z.literal("")),
  originalName: z.string().trim().min(1).max(200),
  mimeType: z.string().min(3).max(100),
  dataBase64: z.string().min(10, "Berkas kosong."),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
});

export const documentSelect = {
  id: true, category: true, title: true, originalName: true, mimeType: true, sizeBytes: true, notes: true, createdAt: true,
  uploadedByRole: true, uploadedById: true, uploadedBy: { select: { name: true } },
} as const;

export const listDocuments = (patientId: string) =>
  prisma.patientDocument.findMany({ where: { patientId, isActive: true }, orderBy: { createdAt: "desc" }, select: documentSelect });

/** Validasi + simpan berkas. Mengirim respons 400 sendiri kalau berkas ditolak. */
export async function createDocument(req: Request, res: Response, patientId: string) {
  const parsed = documentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Data berkas tidak valid." });
    return null;
  }
  const d = parsed.data;
  let saved;
  try {
    saved = saveBase64File(patientId, d.mimeType, d.dataBase64);
  } catch (e) {
    if (e instanceof UploadError) {
      res.status(400).json({ error: e.message });
      return null;
    }
    throw e;
  }
  const doc = await prisma.patientDocument.create({
    data: {
      patientId, category: d.category, title: d.title || d.category, originalName: d.originalName, mimeType: d.mimeType,
      sizeBytes: saved.sizeBytes, storagePath: saved.storagePath, notes: d.notes || null,
      uploadedById: req.user!.id, uploadedByRole: req.user!.role,
    },
    select: documentSelect,
  });
  await writeAudit({ req, action: "UPLOAD_PATIENT_DOCUMENT", resource: "PatientDocument", resourceId: doc.id, metadata: { patientId, category: d.category } });
  return doc;
}

/** Kirim isi berkas. ?inline=1 untuk pratinjau (gambar/PDF) di browser. */
export async function sendDocument(req: Request, res: Response, patientId: string, docId: string) {
  const doc = await prisma.patientDocument.findFirst({ where: { id: docId, patientId, isActive: true } });
  if (!doc) return res.status(404).json({ error: "Berkas tidak ditemukan." });
  let abs: string;
  try {
    abs = absolutePath(doc.storagePath);
  } catch {
    return res.status(400).json({ error: "Lokasi berkas tidak valid." });
  }
  if (!fs.existsSync(abs)) return res.status(410).json({ error: "File fisik tidak ditemukan di server (mungkin folder uploads terhapus)." });
  await writeAudit({ req, action: "VIEW_PATIENT_DOCUMENT", resource: "PatientDocument", resourceId: doc.id });
  const disposition = req.query.inline === "1" ? "inline" : "attachment";
  res.setHeader("Content-Type", doc.mimeType);
  res.setHeader("Content-Disposition", `${disposition}; filename="${safeDownloadName(doc.originalName)}"`);
  res.setHeader("Cache-Control", "private, no-store");
  fs.createReadStream(abs).pipe(res);
}

/** Hapus = sembunyikan (isActive=false). File fisik tetap disimpan untuk jejak audit rekam medis. */
export async function hideDocument(req: Request, patientId: string, docId: string, onlyOwnUpload: boolean) {
  const doc = await prisma.patientDocument.findFirst({ where: { id: docId, patientId, isActive: true } });
  if (!doc) return "NOT_FOUND" as const;
  if (onlyOwnUpload && doc.uploadedById !== req.user!.id) return "FORBIDDEN" as const;
  await prisma.patientDocument.update({ where: { id: doc.id }, data: { isActive: false } });
  await writeAudit({ req, action: "DELETE_PATIENT_DOCUMENT", resource: "PatientDocument", resourceId: doc.id });
  return "OK" as const;
}
