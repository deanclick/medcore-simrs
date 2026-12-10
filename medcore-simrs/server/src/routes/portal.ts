import { NextFunction, Request, Response, Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth } from "../middleware/auth";
import { generateResumePdf } from "../services/resume";
import { generateLetterPdf, letterInclude } from "../services/letters";
import { writeAudit } from "../services/audit";
import { dayBounds, parseLocalDate, startOfDay, todayBounds } from "../lib/dates";
import { createQueueEntry, queueLabel } from "../lib/queue";
import { contactSchema, createDocument, deleteContact, hideDocument, listContacts, listDocuments, sendDocument, upsertContact } from "../services/patientFiles";

const router = Router();
router.use(requireAuth);

/** Batas pendaftaran online. */
const MAX_DAYS_AHEAD = 30;
const MAX_APPOINTMENTS_PER_DOCTOR_PER_DAY = 40;

/** Portal khusus akun PATIENT. Setiap query dibatasi ke pasien yang terhubung dengan akun login. */
async function patientOnly(req: Request, res: Response, next: NextFunction) {
  if (req.user!.role !== "PATIENT") return res.status(403).json({ error: "Khusus akun pasien." });
  const patient = await prisma.patient.findUnique({ where: { userId: req.user!.id } });
  if (!patient) return res.status(404).json({ error: "Akun belum terhubung ke data pasien. Hubungi petugas." });
  (req as any).patient = patient;
  next();
}
router.use(patientOnly);

// ── Profil ──────────────────────────────────────────────────
async function profileOf(patientId: string) {
  const p = await prisma.patient.findUniqueOrThrow({ where: { id: patientId }, include: { insurance: true, user: { select: { email: true } } } });
  return {
    id: p.id, mrn: p.mrn, name: p.name, dateOfBirth: p.dateOfBirth, gender: p.gender, phone: p.phone, address: p.address,
    bloodType: p.bloodType, allergies: p.allergies, email: p.user?.email ?? null,
    birthPlace: p.birthPlace, religion: p.religion, maritalStatus: p.maritalStatus, occupation: p.occupation,
    nikMasked: p.nik ? `${p.nik.slice(0, 4)}********${p.nik.slice(-4)}` : null,
    insuranceProvider: p.insurance.find((i) => i.isPrimary)?.provider ?? p.insurance[0]?.provider ?? null,
    insurancePolicyNumber: p.insurance.find((i) => i.isPrimary)?.policyNumber ?? p.insurance[0]?.policyNumber ?? null,
  };
}

router.get("/me", async (req, res) => {
  res.json(await profileOf((req as any).patient.id));
});

const profileSchema = z.object({
  phone: z.string().regex(/^[0-9+\-\s]{8,20}$/, "Nomor telepon tidak valid."),
  address: z.string().trim().min(5, "Alamat wajib diisi.").max(500),
  bloodType: z.string().max(3).optional().or(z.literal("")),
  allergies: z.string().max(500).optional().or(z.literal("")),
  insuranceProvider: z.string().max(100).optional().or(z.literal("")),
  insurancePolicyNumber: z.string().max(50).optional().or(z.literal("")),
});

/** Pasien memperbarui data kontak, alergi, dan penjamin. Identitas (nama, NIK, tgl lahir, No. RM) hanya bisa diubah petugas. */
router.put("/me", async (req, res) => {
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || "Data tidak valid." });
  const patient = (req as any).patient;
  const d = parsed.data;
  await prisma.$transaction(async (tx) => {
    await tx.patient.update({ where: { id: patient.id }, data: { phone: d.phone, address: d.address, bloodType: d.bloodType || null, allergies: d.allergies || null } });
    if (d.insuranceProvider) {
      const primary = await tx.patientInsurance.findFirst({ where: { patientId: patient.id, isPrimary: true } });
      if (primary) await tx.patientInsurance.update({ where: { id: primary.id }, data: { provider: d.insuranceProvider, policyNumber: d.insurancePolicyNumber || null } });
      else await tx.patientInsurance.create({ data: { patientId: patient.id, provider: d.insuranceProvider, policyNumber: d.insurancePolicyNumber || null, isPrimary: true } });
    }
  });
  await writeAudit({ req, action: "UPDATE_PROFILE_PORTAL", resource: "Patient", resourceId: patient.id });
  res.json(await profileOf(patient.id));
});

router.post("/change-password", async (req, res) => {
  const parsed = z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(8, "Kata sandi baru minimal 8 karakter.") }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || "Data tidak valid." });
  const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
  if (!user || !(await bcrypt.compare(parsed.data.currentPassword, user.passwordHash))) return res.status(400).json({ error: "Kata sandi saat ini salah." });
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(parsed.data.newPassword, 10) } });
  await writeAudit({ req, action: "CHANGE_PASSWORD", resource: "User", resourceId: user.id });
  res.json({ ok: true });
});

// ── Antrean ─────────────────────────────────────────────────
/** Antrean hari ini: nomor saya (per poli), nomor yang sedang dilayani di poli itu, dan jumlah pasien di depan saya. */
router.get("/queue", async (req, res) => {
  const patient = (req as any).patient;
  const { start, end } = todayBounds();
  const mine = await prisma.queueEntry.findMany({
    where: { patientId: patient.id, queueDate: { gte: start, lt: end }, status: { not: "CANCELLED" } },
    include: { department: true, triage: { select: { id: true } }, appointment: { include: { practitioner: { include: { user: true } } } } },
    orderBy: { queueNumber: "asc" },
  });

  const result = await Promise.all(
    mine.map(async (q) => {
      const dayWhere = { departmentId: q.departmentId, queueDate: { gte: start, lt: end } };
      const serving = await prisma.queueEntry.findFirst({
        where: { ...dayWhere, status: { in: ["CALLED", "IN_CONSULTATION"] } },
        orderBy: { queueNumber: "desc" },
      });
      const ahead =
        q.status === "WAITING"
          ? await prisma.queueEntry.count({ where: { ...dayWhere, status: "WAITING", queueNumber: { lt: q.queueNumber } } })
          : 0;
      return {
        id: q.id,
        department: q.department.name,
        doctor: q.appointment?.practitioner?.user?.name ?? null,
        myNumber: q.queueNumber,
        myLabel: queueLabel(q.department.code, q.queueNumber),
        status: q.status,
        vitalsDone: !!q.triage,
        servingNumber: serving?.queueNumber ?? null,
        servingLabel: serving ? queueLabel(q.department.code, serving.queueNumber) : null,
        patientsAhead: ahead,
      };
    })
  );
  res.json({ updatedAt: new Date().toISOString(), entries: result });
});

// ── Pendaftaran online ──────────────────────────────────────
/** Poli dan dokter yang bisa dipilih untuk daftar online. */
router.get("/booking/options", async (_req, res) => {
  const departments = await prisma.department.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    include: { practitioners: { where: { user: { isActive: true } }, include: { user: { select: { name: true } } } } },
  });
  res.json({
    maxDaysAhead: MAX_DAYS_AHEAD,
    departments: departments
      .filter((d) => d.practitioners.length > 0)
      .map((d) => ({ id: d.id, name: d.name, code: d.code, doctors: d.practitioners.map((p) => ({ id: p.id, name: p.user.name, specialty: p.specialty })) })),
  });
});

const bookSchema = z.object({ practitionerId: z.string().uuid(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });

/**
 * Pasien mendaftar kunjungan sendiri dari portal.
 * - Untuk hari ini: langsung mendapat nomor antrean poli.
 * - Untuk hari lain: janji temu tercatat, nomor antrean diambil pada hari kunjungan lewat tombol "Ambil Nomor Antrean".
 */
router.post("/appointments", async (req, res) => {
  const parsed = bookSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Pilih dokter dan tanggal kunjungan." });
  const patient = (req as any).patient;
  const { practitionerId, date } = parsed.data;

  const day = parseLocalDate(date);
  const today = startOfDay();
  const last = new Date(today);
  last.setDate(last.getDate() + MAX_DAYS_AHEAD);
  if (Number.isNaN(day.getTime()) || day < today) return res.status(400).json({ error: "Tanggal kunjungan tidak boleh sebelum hari ini." });
  if (day > last) return res.status(400).json({ error: `Pendaftaran online maksimal ${MAX_DAYS_AHEAD} hari ke depan.` });

  const prac = await prisma.practitioner.findUnique({ where: { id: practitionerId }, include: { user: true, department: true } });
  if (!prac || !prac.departmentId || !prac.department || !prac.user.isActive || !prac.department.isActive) return res.status(404).json({ error: "Dokter tidak ditemukan atau sedang tidak praktik." });

  const { start, end } = dayBounds(day);
  const sameDay = { scheduledAt: { gte: start, lt: end }, status: { notIn: ["CANCELLED", "NO_SHOW"] as any } };
  const dup = await prisma.appointment.findFirst({ where: { patientId: patient.id, departmentId: prac.departmentId, ...sameDay } });
  if (dup) return res.status(409).json({ error: `Anda sudah terdaftar di ${prac.department.name} pada tanggal tersebut.` });
  const taken = await prisma.appointment.count({ where: { practitionerId, ...sameDay } });
  if (taken >= MAX_APPOINTMENTS_PER_DOCTOR_PER_DAY) return res.status(409).json({ error: "Kuota dokter pada tanggal tersebut sudah penuh. Pilih tanggal atau dokter lain." });

  const isToday = start.getTime() === today.getTime();
  const scheduledAt = isToday ? new Date() : new Date(start.getTime() + 8 * 3600 * 1000);
  const appointment = await prisma.appointment.create({
    data: { patientId: patient.id, practitionerId, departmentId: prac.departmentId, scheduledAt, type: "Daftar Online", status: "SCHEDULED" },
  });

  let queue: { queueLabel: string; queueNumber: number } | null = null;
  if (isToday) {
    const q = await createQueueEntry({ departmentId: prac.departmentId, patientId: patient.id, appointmentId: appointment.id });
    await prisma.appointment.update({ where: { id: appointment.id }, data: { status: "WAITING" } });
    queue = { queueNumber: q.queueNumber, queueLabel: queueLabel(prac.department.code, q.queueNumber) };
  }

  await writeAudit({ req, action: "BOOK_APPOINTMENT_PORTAL", resource: "Appointment", resourceId: appointment.id });
  res.status(201).json({ id: appointment.id, department: prac.department.name, doctor: prac.user.name, scheduledAt, queue });
});

/** Ambil nomor antrean pada hari kunjungan (untuk janji temu yang didaftarkan sebelumnya, termasuk kontrol). */
router.post("/appointments/:id/checkin", async (req, res) => {
  const patient = (req as any).patient;
  const appt = await prisma.appointment.findFirst({ where: { id: req.params.id, patientId: patient.id }, include: { department: true, queueEntry: true } });
  if (!appt) return res.status(404).json({ error: "Janji temu tidak ditemukan." });
  const { start, end } = todayBounds();
  if (appt.scheduledAt < start || appt.scheduledAt >= end) return res.status(409).json({ error: "Nomor antrean hanya bisa diambil pada hari kunjungan." });
  if (!["SCHEDULED", "CONFIRMED"].includes(appt.status) && !appt.queueEntry) return res.status(409).json({ error: "Janji temu ini tidak bisa mengambil antrean." });
  const q = await createQueueEntry({ departmentId: appt.departmentId, patientId: patient.id, appointmentId: appt.id });
  if (["SCHEDULED", "CONFIRMED"].includes(appt.status)) await prisma.appointment.update({ where: { id: appt.id }, data: { status: "WAITING" } });
  await writeAudit({ req, action: "CHECKIN_PORTAL", resource: "QueueEntry", resourceId: q.id });
  res.status(201).json({ queueNumber: q.queueNumber, queueLabel: queueLabel(appt.department.code, q.queueNumber) });
});

/** Batalkan janji temu selama pasien belum dipanggil perawat. */
router.post("/appointments/:id/cancel", async (req, res) => {
  const patient = (req as any).patient;
  const appt = await prisma.appointment.findFirst({ where: { id: req.params.id, patientId: patient.id }, include: { queueEntry: true } });
  if (!appt) return res.status(404).json({ error: "Janji temu tidak ditemukan." });
  if (!["SCHEDULED", "CONFIRMED", "WAITING"].includes(appt.status)) return res.status(409).json({ error: "Janji temu ini tidak bisa dibatalkan." });
  if (appt.queueEntry && !["WAITING", "SKIPPED"].includes(appt.queueEntry.status)) return res.status(409).json({ error: "Pasien sudah dipanggil, pembatalan tidak bisa dilakukan." });
  await prisma.$transaction(async (tx) => {
    await tx.appointment.update({ where: { id: appt.id }, data: { status: "CANCELLED" } });
    if (appt.queueEntry) await tx.queueEntry.update({ where: { id: appt.queueEntry.id }, data: { status: "CANCELLED" } });
  });
  await writeAudit({ req, action: "CANCEL_APPOINTMENT_PORTAL", resource: "Appointment", resourceId: appt.id });
  res.json({ ok: true });
});

/** Janji temu: yang akan datang dan hari ini, plus riwayat terbaru. */
router.get("/appointments", async (req, res) => {
  const patient = (req as any).patient;
  const { start, end } = todayBounds();
  const include = { department: true, practitioner: { include: { user: true } }, queueEntry: true };
  const [upcoming, past] = await Promise.all([
    prisma.appointment.findMany({ where: { patientId: patient.id, scheduledAt: { gte: start }, status: { notIn: ["CANCELLED"] } }, include, orderBy: { scheduledAt: "asc" } }),
    prisma.appointment.findMany({ where: { patientId: patient.id, scheduledAt: { lt: start } }, include, orderBy: { scheduledAt: "desc" }, take: 10 }),
  ]);
  const shape = (a: any) => {
    const isToday = a.scheduledAt >= start && a.scheduledAt < end;
    const qStatus = a.queueEntry?.status ?? null;
    return {
      id: a.id,
      scheduledAt: a.scheduledAt,
      status: a.status,
      type: a.type,
      department: a.department.name,
      doctor: a.practitioner.user.name,
      isToday,
      queueLabel: a.queueEntry ? queueLabel(a.department.code, a.queueEntry.queueNumber) : null,
      canCheckin: isToday && !a.queueEntry && ["SCHEDULED", "CONFIRMED"].includes(a.status),
      canCancel: ["SCHEDULED", "CONFIRMED", "WAITING"].includes(a.status) && (!qStatus || ["WAITING", "SKIPPED"].includes(qStatus)),
    };
  };
  res.json({ upcoming: upcoming.map(shape), past: past.map(shape) });
});

// ── Kontak keluarga (dikelola pasien sendiri) ──────────────
router.get("/contacts", async (req, res) => {
  res.json(await listContacts((req as any).patient.id));
});
router.post("/contacts", async (req, res) => {
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || "Data kontak tidak valid." });
  const c = await upsertContact((req as any).patient.id, parsed.data);
  await writeAudit({ req, action: "CREATE_PATIENT_CONTACT_PORTAL", resource: "Patient", resourceId: (req as any).patient.id });
  res.status(201).json(c);
});
router.put("/contacts/:id", async (req, res) => {
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || "Data kontak tidak valid." });
  const c = await upsertContact((req as any).patient.id, parsed.data, req.params.id);
  if (!c) return res.status(404).json({ error: "Kontak tidak ditemukan." });
  await writeAudit({ req, action: "UPDATE_PATIENT_CONTACT_PORTAL", resource: "Patient", resourceId: (req as any).patient.id });
  res.json(c);
});
router.delete("/contacts/:id", async (req, res) => {
  if (!(await deleteContact((req as any).patient.id, req.params.id))) return res.status(404).json({ error: "Kontak tidak ditemukan." });
  await writeAudit({ req, action: "DELETE_PATIENT_CONTACT_PORTAL", resource: "Patient", resourceId: (req as any).patient.id });
  res.json({ ok: true });
});

// ── Berkas milik pasien (KTP, kartu BPJS, rujukan dari faskes lain, dsb.) ──
router.get("/documents", async (req, res) => {
  res.json(await listDocuments((req as any).patient.id));
});
router.post("/documents", async (req, res) => {
  const doc = await createDocument(req, res, (req as any).patient.id);
  if (doc) res.status(201).json(doc);
});
router.get("/documents/:id/file", async (req, res) => {
  await sendDocument(req, res, (req as any).patient.id, req.params.id);
});
/** Pasien hanya bisa menghapus berkas yang ia unggah sendiri. */
router.delete("/documents/:id", async (req, res) => {
  const r = await hideDocument(req, (req as any).patient.id, req.params.id, true);
  if (r === "NOT_FOUND") return res.status(404).json({ error: "Berkas tidak ditemukan." });
  if (r === "FORBIDDEN") return res.status(403).json({ error: "Berkas dari rumah sakit tidak bisa dihapus dari portal." });
  res.json({ ok: true });
});

// ── Riwayat, dokumen, hasil lab ─────────────────────────────
/** Daftar kunjungan selesai beserta ringkasan resume dan surat-surat yang diterbitkan dokter. */
router.get("/resumes", async (req, res) => {
  const patient = (req as any).patient;
  const encounters = await prisma.encounter.findMany({
    where: { patientId: patient.id, status: "COMPLETED" },
    include: {
      practitioner: { include: { user: true, department: true } },
      diagnoses: { include: { icd10Code: true } },
      prescriptions: { include: { items: { include: { medication: true } } } },
      letters: { orderBy: { issuedAt: "asc" } },
    },
    orderBy: { startedAt: "desc" },
  });
  res.json(
    encounters.map((e) => ({
      id: e.id,
      date: e.startedAt,
      doctor: e.practitioner.user.name,
      department: e.practitioner.department?.name ?? null,
      diagnoses: e.diagnoses.map((d) => `${d.icd10Code.code} ${d.icd10Code.description}`),
      medications: e.prescriptions.flatMap((p) => p.items.map((i) => i.medication.name)),
      letters: e.letters.map((l) => ({ id: l.id, type: l.type, letterNumber: l.letterNumber, issuedAt: l.issuedAt, controlDate: l.controlDate, sickDays: l.sickDays, destinationFacility: l.destinationFacility })),
    }))
  );
});

router.get("/resumes/:id/pdf", async (req, res) => {
  const patient = (req as any).patient;
  const encounter = await prisma.encounter.findFirst({
    where: { id: req.params.id, patientId: patient.id, status: "COMPLETED" },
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
  if (!encounter) return res.status(404).json({ error: "Resume tidak ditemukan." });
  await writeAudit({ req, action: "DOWNLOAD_RESUME_PORTAL", resource: "Encounter", resourceId: encounter.id });
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="Resume-${patient.mrn}-${encounter.id.slice(0, 8)}.pdf"`);
  generateResumePdf(encounter).pipe(res);
});

/** Unduh surat kontrol / rujukan / surat sakit milik pasien sendiri (setelah kunjungan selesai). */
router.get("/letters/:id/pdf", async (req, res) => {
  const patient = (req as any).patient;
  const letter = await prisma.letter.findFirst({
    where: { id: req.params.id, encounter: { patientId: patient.id, status: "COMPLETED" } },
    include: letterInclude,
  });
  if (!letter) return res.status(404).json({ error: "Surat tidak ditemukan." });
  await writeAudit({ req, action: "DOWNLOAD_LETTER_PORTAL", resource: "Letter", resourceId: letter.id, metadata: { type: letter.type } });
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${letter.letterNumber.replace(/\//g, "-")}.pdf"`);
  generateLetterPdf(letter).pipe(res);
});

/** Hasil laboratorium. Nilai hanya ditampilkan setelah diverifikasi petugas lab. */
router.get("/labs", async (req, res) => {
  const patient = (req as any).patient;
  const orders = await prisma.labOrder.findMany({
    where: { encounter: { patientId: patient.id } },
    include: {
      encounter: { include: { practitioner: { include: { user: true } } } },
      items: { include: { labTest: true, result: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  res.json(
    orders.map((o) => {
      const released = o.status === "VERIFIED";
      return {
        id: o.id,
        date: o.createdAt,
        doctor: o.encounter.practitioner.user.name,
        status: o.status,
        released,
        items: o.items.map((it) => ({
          id: it.id,
          test: it.labTest.name,
          unit: it.labTest.unit,
          referenceRange: it.labTest.referenceRange,
          value: released ? it.result?.resultValue ?? null : null,
          flag: released ? it.result?.abnormalFlag ?? null : null,
        })),
      };
    })
  );
});

export default router;
