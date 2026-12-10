import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";
import { writeAudit } from "../services/audit";
import { todayBounds } from "../lib/dates";
import { createQueueEntry, queueLabel } from "../lib/queue";

/** Pendaftaran kunjungan di loket, dipakai untuk PASIEN LAMA maupun pasien baru (setelah data pasien dibuat). */
const router = Router();
router.use(requireAuth, requireRole("STAFF"));

/** Cari pasien lama: No. RM, NIK, nama, atau nomor telepon. Menampilkan juga kunjungan aktif hari ini. */
router.get("/search", async (req, res) => {
  const q = String(req.query.q || "").trim();
  if (q.length < 3) return res.json([]);
  const { start, end } = todayBounds();
  const items = await prisma.patient.findMany({
    where: { isActive: true, OR: [{ mrn: { contains: q } }, { nik: { contains: q } }, { name: { contains: q } }, { phone: { contains: q } }] },
    take: 15,
    orderBy: { name: "asc" },
    include: {
      insurance: true,
      contacts: { where: { isEmergency: true }, take: 1 },
      encounters: { orderBy: { startedAt: "desc" }, take: 1, select: { startedAt: true, practitioner: { select: { user: { select: { name: true } }, department: { select: { name: true } } } } } },
      queueEntries: { where: { queueDate: { gte: start, lt: end }, status: { notIn: ["CANCELLED"] } }, include: { department: true } },
    },
  });
  res.json(
    items.map((p) => ({
      id: p.id, mrn: p.mrn, name: p.name, nik: p.nik, gender: p.gender, dateOfBirth: p.dateOfBirth, phone: p.phone, address: p.address,
      allergies: p.allergies,
      insuranceProvider: p.insurance.find((i) => i.isPrimary)?.provider ?? p.insurance[0]?.provider ?? null,
      insurancePolicyNumber: p.insurance.find((i) => i.isPrimary)?.policyNumber ?? p.insurance[0]?.policyNumber ?? null,
      emergencyContact: p.contacts[0] ?? null,
      lastVisit: p.encounters[0] ? { date: p.encounters[0].startedAt, doctor: p.encounters[0].practitioner.user.name, department: p.encounters[0].practitioner.department?.name ?? null } : null,
      todayQueues: p.queueEntries.map((q) => ({ id: q.id, label: queueLabel(q.department.code, q.queueNumber), department: q.department.name, status: q.status })),
    }))
  );
});

const visitSchema = z.object({
  patientId: z.string().uuid(),
  departmentId: z.string().uuid(),
  practitionerId: z.string().uuid(),
  visitType: z.string().trim().max(60).optional(),
  // Penjamin untuk kunjungan ini (pasien lama bisa ganti penjamin, mis. dari Umum ke BPJS).
  insuranceProvider: z.string().trim().max(100).optional().or(z.literal("")),
  insurancePolicyNumber: z.string().trim().max(50).optional().or(z.literal("")),
});

/** Buat janji temu hari ini + nomor antrean poli dalam satu langkah. Menolak pendaftaran ganda di poli yang sama hari ini. */
router.post("/visit", async (req, res) => {
  const parsed = visitSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Pilih pasien, poli, dan dokter." });
  const d = parsed.data;

  const patient = await prisma.patient.findUnique({ where: { id: d.patientId } });
  if (!patient || !patient.isActive) return res.status(404).json({ error: "Pasien tidak ditemukan atau nonaktif." });
  const prac = await prisma.practitioner.findUnique({ where: { id: d.practitionerId }, include: { user: true, department: true } });
  if (!prac || !prac.user.isActive || prac.departmentId !== d.departmentId || !prac.department?.isActive) {
    return res.status(400).json({ error: "Dokter tidak aktif atau tidak praktik di poli ini." });
  }

  const { start, end } = todayBounds();
  const dup = await prisma.appointment.findFirst({
    where: { patientId: patient.id, departmentId: d.departmentId, scheduledAt: { gte: start, lt: end }, status: { notIn: ["CANCELLED", "NO_SHOW", "COMPLETED"] } },
    include: { queueEntry: true },
  });
  if (dup) {
    const label = dup.queueEntry ? queueLabel(prac.department.code, dup.queueEntry.queueNumber) : null;
    return res.status(409).json({ error: `Pasien sudah terdaftar di ${prac.department.name} hari ini${label ? ` (antrean ${label})` : ""}.` });
  }

  if (d.insuranceProvider) {
    const primary = await prisma.patientInsurance.findFirst({ where: { patientId: patient.id, isPrimary: true } });
    if (!primary) await prisma.patientInsurance.create({ data: { patientId: patient.id, provider: d.insuranceProvider, policyNumber: d.insurancePolicyNumber || null, isPrimary: true } });
    else if (primary.provider !== d.insuranceProvider || (d.insurancePolicyNumber && primary.policyNumber !== d.insurancePolicyNumber)) {
      await prisma.patientInsurance.update({ where: { id: primary.id }, data: { provider: d.insuranceProvider, policyNumber: d.insurancePolicyNumber || null } });
    }
  }

  const appointment = await prisma.appointment.create({
    data: { patientId: patient.id, practitionerId: prac.id, departmentId: d.departmentId, scheduledAt: new Date(), type: d.visitType || "Konsultasi", status: "WAITING" },
  });
  const queue = await createQueueEntry({ departmentId: d.departmentId, patientId: patient.id, appointmentId: appointment.id });
  const label = queueLabel(prac.department.code, queue.queueNumber);

  await writeAudit({ req, action: "REGISTER_VISIT", resource: "Appointment", resourceId: appointment.id, metadata: { mrn: patient.mrn, queue: label } });
  res.status(201).json({ appointmentId: appointment.id, mrn: patient.mrn, patientName: patient.name, queueNumber: queue.queueNumber, queueLabel: label, department: prac.department.name, doctor: prac.user.name });
});

export default router;
