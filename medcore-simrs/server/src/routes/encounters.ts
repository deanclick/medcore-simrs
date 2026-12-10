import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";
import { writeAudit } from "../services/audit";
import { generateResumePdf } from "../services/resume";
import { getPractitionerId } from "../lib/practitioner";
import { ownEncounterOrFail } from "../lib/access";
import { parseLocalDate, startOfDay } from "../lib/dates";
import { createLetter } from "../services/letters";

const router = Router();
router.use(requireAuth);

const startSchema = z.object({
  patientId: z.string().uuid().optional(), // diabaikan: pasien diambil dari janji temu
  practitionerId: z.string().uuid().optional(), // diabaikan: server memakai dokter yang sedang login
  appointmentId: z.string().uuid(),
});

/**
 * Dokter membuka rekam medis pasien dari antreannya.
 * - Wajib lewat janji temu/antrean milik dokter ini (tidak bisa membuka pasien lain lewat patientId).
 * - Hanya boleh kalau pasien sudah DIPANGGIL PERAWAT (artinya tanda vital sudah diinput perawat).
 * - Aman diklik berulang: kunjungan yang sudah ada dikembalikan, tidak dibuat ganda.
 */
router.post("/", requireRole("DOCTOR"), async (req, res) => {
  const parsed = startSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Janji temu wajib diisi." });
  const { appointmentId } = parsed.data;

  const practitionerId = await getPractitionerId(req.user!.id);
  if (!practitionerId) return res.status(403).json({ error: "Akun Anda tidak terhubung ke data dokter." });

  const appt = await prisma.appointment.findUnique({ where: { id: appointmentId }, include: { queueEntry: { include: { triage: true } }, encounter: true } });
  if (!appt) return res.status(404).json({ error: "Janji temu tidak ditemukan." });
  if (appt.practitionerId !== practitionerId) {
    await writeAudit({ req, action: "ACCESS_DENIED", resource: "Appointment", resourceId: appt.id });
    return res.status(403).json({ error: "Pasien ini terdaftar ke dokter lain." });
  }
  if (appt.encounter) return res.json(appt.encounter);

  if (!appt.queueEntry || !["CALLED", "IN_CONSULTATION"].includes(appt.queueEntry.status)) {
    return res.status(409).json({ error: "Pasien belum dipanggil oleh perawat." });
  }
  if (!appt.queueEntry.triage) return res.status(409).json({ error: "Tanda vital pasien belum diinput perawat." });

  const encounter = await prisma.$transaction(async (tx) => {
    const created = await tx.encounter.create({ data: { patientId: appt.patientId, practitionerId, appointmentId } });
    await tx.appointment.update({ where: { id: appointmentId }, data: { status: "IN_CONSULTATION" } });
    await tx.queueEntry.updateMany({ where: { appointmentId }, data: { status: "IN_CONSULTATION" } });
    return created;
  });

  await writeAudit({ req, action: "START_ENCOUNTER", resource: "Encounter", resourceId: encounter.id });
  res.status(201).json(encounter);
});

router.get("/icd10/search", async (req, res) => {
  const { q = "" } = req.query as Record<string, string>;
  const results = await prisma.icd10Code.findMany({
    where: { isActive: true, OR: [{ code: { contains: String(q) } }, { description: { contains: String(q) } }] },
    take: 20,
  });
  res.json(results);
});

router.get("/:id", async (req, res) => {
  const encounter = await prisma.encounter.findUnique({
    where: { id: req.params.id },
    include: {
      patient: true,
      practitioner: { include: { user: true } },
      appointment: { include: { queueEntry: { include: { triage: { include: { recordedBy: { select: { name: true } } } } } } } },
      medicalRecords: { include: { vitalSigns: true, author: { select: { name: true } } }, orderBy: { createdAt: "desc" } },
      diagnoses: { include: { icd10Code: true, author: { select: { name: true } } } },
      prescriptions: { include: { items: { include: { medication: true } } } },
      labOrders: { include: { items: { include: { labTest: true, result: true } } } },
      letters: { orderBy: { issuedAt: "desc" } },
    },
  });
  if (!encounter) return res.status(404).json({ error: "Kunjungan tidak ditemukan." });

  // Dokter hanya boleh membuka kunjungan miliknya, termasuk kalau alamat/ID ditebak langsung.
  if (req.user!.role === "DOCTOR") {
    const myId = await getPractitionerId(req.user!.id);
    if (!myId || encounter.practitionerId !== myId) {
      await writeAudit({ req, action: "ACCESS_DENIED", resource: "Encounter", resourceId: encounter.id });
      return res.status(403).json({ error: "Kunjungan ini milik dokter lain." });
    }
  }
  res.json(encounter);
});

// Tanda vital diinput PERAWAT di antrean (Triage). Catatan dokter tidak lagi memuat tanda vital.
const recordSchema = z.object({
  chiefComplaint: z.string().optional(),
  historyOfIllness: z.string().optional(),
  pastMedicalHistory: z.string().optional(),
  familyHistory: z.string().optional(),
  allergies: z.string().optional(),
  physicalExam: z.string().optional(),
  assessment: z.string().optional(),
  treatmentPlan: z.string().optional(),
  followUpPlan: z.string().optional(),
  notes: z.string().optional(),
});

// Medical records are append-only: every save creates a NEW row, never overwrites a previous one.
router.post("/:id/medical-records", requireRole("DOCTOR"), async (req, res) => {
  const parsed = recordSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  if (!(await ownEncounterOrFail(req, res, req.params.id))) return;

  const record = await prisma.medicalRecord.create({
    data: { encounterId: req.params.id, authorId: req.user!.id, ...parsed.data },
  });

  await writeAudit({ req, action: "CREATE_MEDICAL_RECORD", resource: "MedicalRecord", resourceId: record.id });
  res.status(201).json(record);
});

const diagnosisSchema = z.object({
  icd10Code: z.string().min(1),
  isPrimary: z.boolean().optional(),
});

router.post("/:id/diagnoses", requireRole("DOCTOR"), async (req, res) => {
  const parsed = diagnosisSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  if (!(await ownEncounterOrFail(req, res, req.params.id))) return;

  const icd10 = await prisma.icd10Code.findUnique({ where: { code: parsed.data.icd10Code } });
  if (!icd10 || !icd10.isActive) return res.status(400).json({ error: "Kode ICD-10 tidak ditemukan. Gunakan pencarian diagnosis." });

  const diagnosis = await prisma.diagnosis.create({
    data: { encounterId: req.params.id, icd10CodeId: icd10.id, isPrimary: parsed.data.isPrimary ?? true, authorId: req.user!.id },
    include: { icd10Code: true },
  });

  await writeAudit({ req, action: "CREATE_DIAGNOSIS", resource: "Diagnosis", resourceId: diagnosis.id, metadata: { icd10: icd10.code } });
  res.status(201).json(diagnosis);
});

router.patch("/:id/complete", requireRole("DOCTOR"), async (req, res) => {
  const found = await ownEncounterOrFail(req, res, req.params.id);
  if (!found) return;

  // Menyelesaikan kunjungan ikut menutup antrean dan janji temunya.
  const encounter = await prisma.$transaction(async (tx) => {
    const done = await tx.encounter.update({ where: { id: found.id }, data: { status: "COMPLETED", endedAt: new Date() } });
    if (found.appointmentId) {
      await tx.appointment.update({ where: { id: found.appointmentId }, data: { status: "COMPLETED" } });
      await tx.queueEntry.updateMany({ where: { appointmentId: found.appointmentId }, data: { status: "COMPLETED", completedAt: new Date() } });
    }
    return done;
  });
  await writeAudit({ req, action: "COMPLETE_ENCOUNTER", resource: "Encounter", resourceId: encounter.id });
  res.json(encounter);
});

// ── Surat kontrol / rujukan / keterangan sakit ──
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal tidak valid.");
const letterSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("CONTROL"),
    controlDate: dateStr,
    reason: z.string().max(1000).optional(),
    notes: z.string().max(1000).optional(),
    createAppointment: z.boolean().optional(),
  }),
  z.object({
    type: z.literal("REFERRAL"),
    destinationFacility: z.string().min(2, "Fasilitas tujuan wajib diisi.").max(200),
    destinationSpecialty: z.string().min(2, "Poli/spesialis tujuan wajib diisi.").max(200),
    reason: z.string().min(3, "Alasan rujukan wajib diisi.").max(2000),
    notes: z.string().max(2000).optional(),
  }),
  z.object({
    type: z.literal("SICK"),
    sickStartDate: dateStr,
    sickDays: z.number().int().min(1, "Minimal 1 hari.").max(30, "Maksimal 30 hari."),
    notes: z.string().max(1000).optional(),
  }),
]);

router.post("/:id/letters", requireRole("DOCTOR"), async (req, res) => {
  const parsed = letterSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || "Data surat tidak valid." });
  const encounter = await ownEncounterOrFail(req, res, req.params.id);
  if (!encounter) return;
  const d = parsed.data;

  if (d.type === "CONTROL" && parseLocalDate(d.controlDate) < startOfDay()) {
    return res.status(400).json({ error: "Tanggal kontrol tidak boleh sebelum hari ini." });
  }

  const letter = await createLetter({
    type: d.type,
    encounterId: encounter.id,
    issuedById: req.user!.id,
    controlDate: d.type === "CONTROL" ? parseLocalDate(d.controlDate) : undefined,
    destinationFacility: d.type === "REFERRAL" ? d.destinationFacility : undefined,
    destinationSpecialty: d.type === "REFERRAL" ? d.destinationSpecialty : undefined,
    sickStartDate: d.type === "SICK" ? parseLocalDate(d.sickStartDate) : undefined,
    sickDays: d.type === "SICK" ? d.sickDays : undefined,
    reason: d.type === "SICK" ? undefined : d.reason,
    notes: d.notes,
  });

  // Surat kontrol otomatis membuat janji temu kontrol dengan dokter yang sama, supaya pasien bisa melihat dan mendaftar antrean dari portal.
  let appointmentId: string | null = null;
  if (d.type === "CONTROL" && d.createAppointment !== false) {
    const prac = await prisma.practitioner.findUnique({ where: { id: encounter.practitionerId } });
    if (prac?.departmentId) {
      const day = parseLocalDate(d.controlDate);
      const next = new Date(day);
      next.setDate(next.getDate() + 1);
      const dup = await prisma.appointment.findFirst({
        where: { patientId: encounter.patientId, practitionerId: prac.id, scheduledAt: { gte: day, lt: next }, status: { not: "CANCELLED" } },
      });
      if (!dup) {
        const at = new Date(day);
        at.setHours(8, 0, 0, 0);
        const appt = await prisma.appointment.create({
          data: { patientId: encounter.patientId, practitionerId: prac.id, departmentId: prac.departmentId, scheduledAt: at, type: "Kontrol", status: "SCHEDULED" },
        });
        appointmentId = appt.id;
      }
    }
  }

  await writeAudit({ req, action: "CREATE_LETTER", resource: "Letter", resourceId: letter.id, metadata: { type: letter.type, number: letter.letterNumber } });
  res.status(201).json({ ...letter, appointmentId });
});

// ── Resume Kunjungan (visit resume / patient-facing summary) ──
router.get("/:id/resume", async (req, res) => {
  const encounter = await prisma.encounter.findUnique({
    where: { id: req.params.id },
    include: {
      patient: { include: { insurance: true } },
      practitioner: { include: { user: true, department: true } },
      appointment: { include: { queueEntry: { include: { triage: true } } } },
      medicalRecords: { include: { vitalSigns: true }, orderBy: { createdAt: "desc" } },
      diagnoses: { include: { icd10Code: true } },
      prescriptions: { include: { items: { include: { medication: true } } } },
      labOrders: { include: { items: { include: { labTest: true, result: true } } } },
      billItems: true,
    },
  });
  if (!encounter) return res.status(404).json({ error: "Kunjungan tidak ditemukan." });

  if (req.user!.role === "DOCTOR") {
    const myId = await getPractitionerId(req.user!.id);
    if (!myId || encounter.practitionerId !== myId) {
      await writeAudit({ req, action: "ACCESS_DENIED", resource: "Encounter", resourceId: encounter.id });
      return res.status(403).json({ error: "Kunjungan ini milik dokter lain." });
    }
  }

  await writeAudit({ req, action: "DOWNLOAD_RESUME", resource: "Encounter", resourceId: encounter.id });

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="Resume-${encounter.patient.mrn}-${encounter.id.slice(0, 8)}.pdf"`);
  generateResumePdf(encounter).pipe(res);
});

export default router;
