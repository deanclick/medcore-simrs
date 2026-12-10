import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";
import { writeAudit } from "../services/audit";
import { getPractitionerId } from "../lib/practitioner";

const router = Router();
router.use(requireAuth);

const createSchema = z.object({
  patientId: z.string().uuid(),
  practitionerId: z.string().uuid(),
  departmentId: z.string().uuid(),
  scheduledAt: z.string(),
  type: z.string().optional(),
});

router.get("/", async (req, res) => {
  const { date, practitionerId, status } = req.query as Record<string, string>;
  const where: any = {};
  if (date) {
    const start = new Date(date);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    where.scheduledAt = { gte: start, lt: end };
  }
  if (req.user!.role === "DOCTOR") {
    // Dokter hanya melihat janji temu miliknya sendiri.
    where.practitionerId = (await getPractitionerId(req.user!.id)) ?? "__none__";
  } else if (practitionerId) {
    where.practitionerId = practitionerId;
  }
  if (status) where.status = status;

  const appointments = await prisma.appointment.findMany({
    where,
    orderBy: { scheduledAt: "asc" },
    include: { patient: true, practitioner: { include: { user: true } }, department: true, queueEntry: true },
  });
  res.json(appointments);
});

router.post("/", requireRole("STAFF"), async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const data = parsed.data;

  const appointment = await prisma.appointment.create({
    data: {
      patientId: data.patientId,
      practitionerId: data.practitionerId,
      departmentId: data.departmentId,
      scheduledAt: new Date(data.scheduledAt),
      type: data.type || "Konsultasi",
      status: "SCHEDULED",
    },
  });

  await writeAudit({ req, action: "CREATE_APPOINTMENT", resource: "Appointment", resourceId: appointment.id });
  res.status(201).json(appointment);
});

const STATUSES = ["SCHEDULED", "CONFIRMED", "WAITING", "IN_CONSULTATION", "COMPLETED", "CANCELLED", "NO_SHOW"];

router.patch("/:id/status", requireRole("STAFF", "NURSE", "DOCTOR"), async (req, res) => {
  const { status } = req.body as { status: string };
  if (!STATUSES.includes(status)) return res.status(400).json({ error: "Status tidak valid." });
  if (req.user!.role === "DOCTOR") {
    const found = await prisma.appointment.findUnique({ where: { id: req.params.id } });
    const myId = await getPractitionerId(req.user!.id);
    if (!found || !myId || found.practitionerId !== myId) {
      return res.status(403).json({ error: "Janji temu ini milik dokter lain." });
    }
  }
  const appointment = await prisma.appointment.update({ where: { id: req.params.id }, data: { status: status as any } });
  await writeAudit({ req, action: "UPDATE_APPOINTMENT_STATUS", resource: "Appointment", resourceId: appointment.id, metadata: { status } });
  res.json(appointment);
});

export default router;
