import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";
import { writeAudit } from "../services/audit";
import { ownEncounterOrFail } from "../lib/access";

const router = Router();
router.use(requireAuth);

router.get("/medications", async (_req, res) => {
  const medications = await prisma.medication.findMany({ where: { isActive: true }, orderBy: { name: "asc" } });
  res.json(medications);
});

const prescriptionSchema = z.object({
  encounterId: z.string().uuid(),
  items: z
    .array(
      z.object({
        medicationId: z.string().uuid(),
        dose: z.string(),
        route: z.string(),
        frequency: z.string(),
        durationDays: z.number().int().positive(),
        quantity: z.number().int().positive(),
        instructions: z.string().optional(),
      })
    )
    .min(1),
});

router.post("/prescriptions", requireRole("DOCTOR"), async (req, res) => {
  const parsed = prescriptionSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  if (!(await ownEncounterOrFail(req, res, parsed.data.encounterId))) return;
  const medIds = [...new Set(parsed.data.items.map((i) => i.medicationId))];
  const activeMeds = await prisma.medication.count({ where: { id: { in: medIds }, isActive: true } });
  if (activeMeds !== medIds.length) return res.status(400).json({ error: "Ada obat yang tidak ditemukan atau sudah nonaktif." });

  const prescription = await prisma.prescription.create({
    data: {
      encounterId: parsed.data.encounterId,
      items: { create: parsed.data.items },
    },
    include: { items: { include: { medication: true } } },
  });

  await writeAudit({ req, action: "CREATE_PRESCRIPTION", resource: "Prescription", resourceId: prescription.id });
  res.status(201).json(prescription);
});

export default router;
