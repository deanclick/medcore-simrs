import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";
import { writeAudit } from "../services/audit";
import { getPractitionerId } from "../lib/practitioner";
import { todayBounds } from "../lib/dates";
import { createQueueEntry, queueLabel } from "../lib/queue";

const router = Router();
router.use(requireAuth);

const withLabel = (q: any) => ({ ...q, queueLabel: queueLabel(q.department?.code, q.queueNumber) });

router.get("/", async (req, res) => {
  const { departmentId, practitionerId } = req.query as Record<string, string>;
  const { start, end } = todayBounds();
  const where: any = { queueDate: { gte: start, lt: end }, status: { not: "CANCELLED" }, ...(departmentId ? { departmentId } : {}) };

  // Dokter hanya melihat pasien yang didaftarkan ke dirinya sendiri (dipaksa di server, bukan di UI).
  if (req.user!.role === "DOCTOR") {
    const myId = await getPractitionerId(req.user!.id);
    where.appointment = { practitionerId: myId ?? "__none__" };
  } else if (practitionerId) {
    where.appointment = { practitionerId };
  }

  const entries = await prisma.queueEntry.findMany({
    where,
    orderBy: [{ departmentId: "asc" }, { queueNumber: "asc" }],
    include: {
      patient: true,
      department: true,
      triage: true,
      appointment: { include: { practitioner: { include: { user: { select: { name: true } } } } } },
    },
  });
  res.json(entries.map(withLabel));
});

const createSchema = z.object({
  patientId: z.string().uuid(),
  departmentId: z.string().uuid(),
  appointmentId: z.string().uuid().optional(),
});

/** Nomor antrean dibuat per poli, per hari, di server. */
router.post("/", requireRole("STAFF"), async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const entry = await createQueueEntry(parsed.data);
  if (parsed.data.appointmentId) {
    await prisma.appointment.updateMany({ where: { id: parsed.data.appointmentId, status: { in: ["SCHEDULED", "CONFIRMED"] } }, data: { status: "WAITING" } });
  }
  const dept = await prisma.department.findUnique({ where: { id: entry.departmentId } });
  await writeAudit({ req, action: "CREATE_QUEUE_ENTRY", resource: "QueueEntry", resourceId: entry.id, metadata: { queueNumber: entry.queueNumber } });
  res.status(201).json({ ...entry, queueLabel: queueLabel(dept?.code, entry.queueNumber) });
});

const num = (min: number, max: number) => z.number().min(min).max(max);
const vitalsSchema = z
  .object({
    chiefComplaint: z.string().max(1000).optional(),
    bloodPressureSys: num(20, 300),
    bloodPressureDia: num(10, 200),
    heartRate: num(10, 300).optional(),
    respiratoryRate: num(1, 100).optional(),
    temperature: num(25, 45),
    spo2: num(1, 100).optional(),
    weightKg: num(0.2, 500),
    heightCm: num(20, 250).optional(),
  })
  .refine((v) => v.bloodPressureSys > v.bloodPressureDia, { message: "Tekanan sistolik harus lebih tinggi daripada diastolik." });

/** Perawat menginput tanda vital + keluhan awal sebelum pasien dipanggil ke dokter. Boleh diperbaiki sampai pemeriksaan dimulai. */
router.put("/:id/vitals", requireRole("NURSE"), async (req, res) => {
  const parsed = vitalsSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || "Data tanda vital tidak valid." });
  const entry = await prisma.queueEntry.findUnique({ where: { id: req.params.id } });
  if (!entry) return res.status(404).json({ error: "Antrean tidak ditemukan." });
  if (!["WAITING", "CALLED", "SKIPPED"].includes(entry.status)) {
    return res.status(409).json({ error: "Tanda vital tidak bisa diubah setelah pemeriksaan dokter dimulai atau antrean ditutup." });
  }
  const v = parsed.data;
  const data = {
    chiefComplaint: v.chiefComplaint?.trim() || null,
    bloodPressureSys: Math.round(v.bloodPressureSys),
    bloodPressureDia: Math.round(v.bloodPressureDia),
    heartRate: v.heartRate != null ? Math.round(v.heartRate) : null,
    respiratoryRate: v.respiratoryRate != null ? Math.round(v.respiratoryRate) : null,
    temperature: v.temperature,
    spo2: v.spo2 != null ? Math.round(v.spo2) : null,
    weightKg: v.weightKg,
    heightCm: v.heightCm ?? null,
    recordedById: req.user!.id,
  };
  const triage = await prisma.triage.upsert({ where: { queueEntryId: entry.id }, update: data, create: { queueEntryId: entry.id, ...data } });
  await writeAudit({ req, action: "RECORD_VITALS", resource: "QueueEntry", resourceId: entry.id });
  res.json(triage);
});

// Yang memanggil antrean adalah PERAWAT, bukan dokter. Tanda vital harus sudah diinput perawat lebih dulu.
router.patch("/:id/call", requireRole("NURSE"), async (req, res) => {
  const found = await prisma.queueEntry.findUnique({ where: { id: req.params.id }, include: { triage: true } });
  if (!found) return res.status(404).json({ error: "Antrean tidak ditemukan." });
  if (!["WAITING", "CALLED", "SKIPPED"].includes(found.status)) return res.status(409).json({ error: "Antrean ini tidak bisa dipanggil." });
  if (!found.triage) return res.status(409).json({ error: "Input tanda vital pasien dulu sebelum memanggil ke dokter." });
  const entry = await prisma.queueEntry.update({ where: { id: found.id }, data: { status: "CALLED", calledAt: new Date() } });
  await writeAudit({ req, action: "CALL_QUEUE", resource: "QueueEntry", resourceId: entry.id });
  res.json(entry);
});

router.patch("/:id/skip", requireRole("NURSE"), async (req, res) => {
  const entry = await prisma.queueEntry.update({ where: { id: req.params.id }, data: { status: "SKIPPED" } });
  await writeAudit({ req, action: "SKIP_QUEUE", resource: "QueueEntry", resourceId: entry.id });
  res.json(entry);
});

router.patch("/:id/complete", requireRole("NURSE"), async (req, res) => {
  const entry = await prisma.queueEntry.update({ where: { id: req.params.id }, data: { status: "COMPLETED", completedAt: new Date() } });
  await writeAudit({ req, action: "COMPLETE_QUEUE", resource: "QueueEntry", resourceId: entry.id });
  res.json(entry);
});

// Status "sedang diperiksa" diatur otomatis saat dokter membuka rekam medis (POST /api/encounters).

export default router;
