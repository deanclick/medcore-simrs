import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";
import { writeAudit } from "../services/audit";
import { getPractitionerId } from "../lib/practitioner";
import { ownEncounterOrFail } from "../lib/access";

const router = Router();
router.use(requireAuth);

router.get("/tests", async (_req, res) => {
  res.json(await prisma.labTest.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }));
});

const orderSchema = z.object({
  encounterId: z.string().uuid(),
  labTestIds: z.array(z.string().uuid()).min(1),
});

router.post("/orders", requireRole("DOCTOR"), async (req, res) => {
  const parsed = orderSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  if (!(await ownEncounterOrFail(req, res, parsed.data.encounterId))) return;

  const order = await prisma.labOrder.create({
    data: {
      encounterId: parsed.data.encounterId,
      items: { create: parsed.data.labTestIds.map((labTestId) => ({ labTestId })) },
    },
    include: { items: { include: { labTest: true } } },
  });

  await writeAudit({ req, action: "CREATE_LAB_ORDER", resource: "LabOrder", resourceId: order.id });
  res.status(201).json(order);
});

router.get("/orders", requireRole("DOCTOR"), async (req, res) => {
  const { status } = req.query as Record<string, string>;
  // Dokter hanya melihat order lab dari kunjungan miliknya.
  const myId = await getPractitionerId(req.user!.id);
  const orders = await prisma.labOrder.findMany({
    where: { ...(status ? { status: status as any } : {}), encounter: { practitionerId: myId ?? "__none__" } },
    include: { items: { include: { labTest: true, result: true } }, encounter: { include: { patient: true } } },
    orderBy: { createdAt: "desc" },
  });
  res.json(orders);
});

export default router;
