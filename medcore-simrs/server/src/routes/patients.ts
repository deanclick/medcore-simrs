import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";
import { writeAudit } from "../services/audit";
import { getPractitionerId } from "../lib/practitioner";
import { doctorPatientFilter, patientAccessOrFail } from "../lib/access";
import { createPatientWithMrn } from "../lib/patient";
import { contactSchema, createDocument, deleteContact, hideDocument, listContacts, listDocuments, sendDocument, upsertContact } from "../services/patientFiles";

const router = Router();
router.use(requireAuth);

const opt = (max: number) => z.string().trim().max(max).optional().or(z.literal(""));
const patientSchema = z.object({
  name: z.string().trim().min(1, "Nama wajib diisi.").max(120),
  nik: z.string().regex(/^\d{16}$/, "NIK harus 16 digit angka.").optional().or(z.literal("")),
  gender: z.enum(["MALE", "FEMALE"]),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal lahir tidak valid."),
  birthPlace: opt(100),
  religion: opt(60),
  maritalStatus: opt(60),
  occupation: opt(100),
  phone: opt(20),
  address: opt(500),
  bloodType: opt(5),
  allergies: opt(500),
  insuranceProvider: opt(100),
  insurancePolicyNumber: opt(50),
  // Kontak keluarga boleh langsung diisi saat pendaftaran pasien baru.
  contacts: z.array(contactSchema).max(5).optional(),
});

/** Daftar pasien. Dokter hanya melihat pasien yang pernah/sedang didaftarkan ke dirinya (dipaksa di server). */
router.get("/", async (req, res) => {
  const { search = "", page = "1", pageSize = "20" } = req.query as Record<string, string>;
  const take = Math.min(Number(pageSize) || 20, 100);
  const skip = (Math.max(Number(page) || 1, 1) - 1) * take;

  const conditions: any[] = [];
  if (search) {
    conditions.push({ OR: [{ name: { contains: String(search) } }, { mrn: { contains: String(search) } }, { nik: { contains: String(search) } }, { phone: { contains: String(search) } }] });
  }
  if (req.user!.role === "DOCTOR") {
    const myId = await getPractitionerId(req.user!.id);
    conditions.push(myId ? doctorPatientFilter(myId) : { id: "__none__" });
  }
  const where = conditions.length ? { AND: conditions } : {};

  const [items, total] = await Promise.all([
    prisma.patient.findMany({ where, take, skip, orderBy: { createdAt: "desc" }, include: { insurance: true } }),
    prisma.patient.count({ where }),
  ]);

  res.json({ items, total, page: Number(page) || 1, pageSize: take });
});

router.get("/:id", async (req, res) => {
  const isDoctor = req.user!.role === "DOCTOR";
  let myId: string | null = null;

  if (isDoctor) {
    myId = await getPractitionerId(req.user!.id);
    const related = myId ? await prisma.patient.findFirst({ where: { id: req.params.id, ...doctorPatientFilter(myId) }, select: { id: true } }) : null;
    if (!related) {
      await writeAudit({ req, action: "ACCESS_DENIED", resource: "Patient", resourceId: req.params.id });
      return res.status(403).json({ error: "Pasien ini bukan pasien Anda." });
    }
  }

  // Dokter hanya melihat kunjungan dan janji temu miliknya sendiri, bukan milik dokter lain.
  const ownOnly = isDoctor ? { where: { practitionerId: myId! } } : {};
  const patient = await prisma.patient.findUnique({
    where: { id: req.params.id },
    include: {
      insurance: true,
      contacts: { orderBy: [{ isEmergency: "desc" }, { createdAt: "asc" }] },
      appointments: { ...ownOnly, orderBy: { scheduledAt: "desc" }, include: { practitioner: { include: { user: true } }, department: true, encounter: { select: { id: true, status: true } } } },
      encounters: {
        ...ownOnly,
        orderBy: { startedAt: "desc" },
        include: {
          medicalRecords: { include: { vitalSigns: true } },
          diagnoses: { include: { icd10Code: true } },
          prescriptions: { include: { items: { include: { medication: true } } } },
          labOrders: { include: { items: { include: { labTest: true, result: true } } } },
          appointment: { include: { queueEntry: { include: { triage: true } } } },
        },
      },
    },
  });
  if (!patient) return res.status(404).json({ error: "Pasien tidak ditemukan." });
  await writeAudit({ req, action: "VIEW_MEDICAL_RECORD", resource: "Patient", resourceId: patient.id });
  res.json(patient);
});

router.post("/", requireRole("STAFF"), async (req, res) => {
  const parsed = patientSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || "Data pasien tidak valid." });
  const data = parsed.data;

  // NIK unik: kalau NIK sudah terdaftar, ini PASIEN LAMA. Jangan buat duplikat; minta petugas memakai menu "Pasien Lama".
  if (data.nik) {
    const existing = await prisma.patient.findUnique({ where: { nik: data.nik }, select: { id: true, mrn: true, name: true, dateOfBirth: true } });
    if (existing) return res.status(409).json({ error: `NIK ini sudah terdaftar sebagai pasien lama (${existing.mrn} - ${existing.name}).`, existing });
  }

  const emergencyIdx = data.contacts?.findIndex((c) => c.isEmergency) ?? -1;
  const patient = await createPatientWithMrn({
    name: data.name,
    nik: data.nik || null,
    gender: data.gender,
    dateOfBirth: new Date(data.dateOfBirth),
    birthPlace: data.birthPlace || null,
    religion: data.religion || null,
    maritalStatus: data.maritalStatus || null,
    occupation: data.occupation || null,
    phone: data.phone || null,
    address: data.address || null,
    bloodType: data.bloodType || null,
    allergies: data.allergies || null,
    insurance: data.insuranceProvider
      ? { create: [{ provider: data.insuranceProvider, policyNumber: data.insurancePolicyNumber || null, isPrimary: true }] }
      : undefined,
    contacts: data.contacts?.length
      ? {
          create: data.contacts.map((c, i) => ({
            name: c.name, relationship: c.relationship, phone: c.phone, address: c.address || null, notes: c.notes || null,
            isEmergency: emergencyIdx >= 0 ? i === emergencyIdx : i === 0,
          })),
        }
      : undefined,
  });

  await writeAudit({ req, action: "CREATE_PATIENT", resource: "Patient", resourceId: patient.id, metadata: { mrn: patient.mrn } });
  res.status(201).json(patient);
});

router.put("/:id", requireRole("STAFF"), async (req, res) => {
  const parsed = patientSchema.omit({ contacts: true }).partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || "Data pasien tidak valid." });
  const data = parsed.data;
  const found = await prisma.patient.findUnique({ where: { id: req.params.id } });
  if (!found) return res.status(404).json({ error: "Pasien tidak ditemukan." });
  if (data.nik && data.nik !== found.nik) {
    const other = await prisma.patient.findUnique({ where: { nik: data.nik } });
    if (other) return res.status(409).json({ error: `NIK sudah dipakai pasien lain (${other.mrn}).` });
  }
  // undefined = tidak diubah, "" = dikosongkan
  const nul = (v: string | undefined) => (v === undefined ? undefined : v || null);

  const patient = await prisma.$transaction(async (tx) => {
    const p = await tx.patient.update({
      where: { id: found.id },
      data: {
        ...(data.name && { name: data.name }),
        ...(data.gender && { gender: data.gender }),
        ...(data.dateOfBirth && { dateOfBirth: new Date(data.dateOfBirth) }),
        ...(data.nik !== undefined && { nik: data.nik || null }),
        birthPlace: nul(data.birthPlace),
        religion: nul(data.religion),
        maritalStatus: nul(data.maritalStatus),
        occupation: nul(data.occupation),
        phone: nul(data.phone),
        address: nul(data.address),
        bloodType: nul(data.bloodType),
        allergies: nul(data.allergies),
      },
    });
    if (data.insuranceProvider) {
      const primary = await tx.patientInsurance.findFirst({ where: { patientId: p.id, isPrimary: true } });
      if (primary) await tx.patientInsurance.update({ where: { id: primary.id }, data: { provider: data.insuranceProvider, policyNumber: data.insurancePolicyNumber || null } });
      else await tx.patientInsurance.create({ data: { patientId: p.id, provider: data.insuranceProvider, policyNumber: data.insurancePolicyNumber || null, isPrimary: true } });
    }
    return p;
  });

  await writeAudit({ req, action: "UPDATE_PATIENT", resource: "Patient", resourceId: patient.id });
  res.json(patient);
});

// ── Kontak keluarga ─────────────────────────────────────────
// Dibaca: petugas, perawat, dokter (pasiennya sendiri). Diubah: petugas pendaftaran.
router.get("/:id/contacts", async (req, res) => {
  if (!(await patientAccessOrFail(req, res, req.params.id))) return;
  res.json(await listContacts(req.params.id));
});

router.post("/:id/contacts", requireRole("STAFF"), async (req, res) => {
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || "Data kontak tidak valid." });
  if (!(await patientAccessOrFail(req, res, req.params.id))) return;
  const contact = await upsertContact(req.params.id, parsed.data);
  await writeAudit({ req, action: "CREATE_PATIENT_CONTACT", resource: "Patient", resourceId: req.params.id });
  res.status(201).json(contact);
});

router.put("/:id/contacts/:contactId", requireRole("STAFF"), async (req, res) => {
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || "Data kontak tidak valid." });
  const contact = await upsertContact(req.params.id, parsed.data, req.params.contactId);
  if (!contact) return res.status(404).json({ error: "Kontak tidak ditemukan." });
  await writeAudit({ req, action: "UPDATE_PATIENT_CONTACT", resource: "Patient", resourceId: req.params.id });
  res.json(contact);
});

router.delete("/:id/contacts/:contactId", requireRole("STAFF"), async (req, res) => {
  if (!(await deleteContact(req.params.id, req.params.contactId))) return res.status(404).json({ error: "Kontak tidak ditemukan." });
  await writeAudit({ req, action: "DELETE_PATIENT_CONTACT", resource: "Patient", resourceId: req.params.id });
  res.json({ ok: true });
});

// ── Berkas pasien ───────────────────────────────────────────
// Petugas, perawat, dan dokter (pasiennya sendiri) bisa melihat & mengunggah. Hapus: petugas, atau pengunggahnya sendiri.
router.get("/:id/documents", async (req, res) => {
  if (!(await patientAccessOrFail(req, res, req.params.id))) return;
  res.json(await listDocuments(req.params.id));
});

router.post("/:id/documents", requireRole("STAFF", "NURSE", "DOCTOR"), async (req, res) => {
  if (!(await patientAccessOrFail(req, res, req.params.id))) return;
  const doc = await createDocument(req, res, req.params.id);
  if (doc) res.status(201).json(doc);
});

router.get("/:id/documents/:docId/file", async (req, res) => {
  if (!(await patientAccessOrFail(req, res, req.params.id))) return;
  await sendDocument(req, res, req.params.id, req.params.docId);
});

router.delete("/:id/documents/:docId", requireRole("STAFF", "NURSE", "DOCTOR"), async (req, res) => {
  if (!(await patientAccessOrFail(req, res, req.params.id))) return;
  const r = await hideDocument(req, req.params.id, req.params.docId, req.user!.role !== "STAFF");
  if (r === "NOT_FOUND") return res.status(404).json({ error: "Berkas tidak ditemukan." });
  if (r === "FORBIDDEN") return res.status(403).json({ error: "Hanya petugas pendaftaran atau pengunggah berkas yang bisa menghapus." });
  res.json({ ok: true });
});

router.delete("/:id", requireRole("STAFF"), async (req, res) => {
  const patient = await prisma.patient.update({ where: { id: req.params.id }, data: { isActive: false } });
  await writeAudit({ req, action: "DEACTIVATE_PATIENT", resource: "Patient", resourceId: patient.id });
  res.json({ ok: true });
});

export default router;
