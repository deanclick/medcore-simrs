import { Router, Request } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";
import { writeAudit } from "../services/audit";

/**
 * Paket resep.
 * - DOKTER: melihat paket pribadinya + paket bersama (semua poli / poli dokter itu). Membuat & mengubah paket PRIBADI.
 * - ADMIN : membuat & mengubah paket BERSAMA (bisa dibatasi ke satu poli).
 * Dokter lain tidak bisa melihat atau mengubah paket pribadi dokter lain (dicek di server).
 */
const router = Router();
router.use(requireAuth, requireRole("DOCTOR", "ADMIN"));

const include = {
  items: { orderBy: { sortOrder: "asc" as const }, include: { medication: { select: { id: true, name: true, form: true, unit: true, isActive: true } } } },
  department: { select: { id: true, name: true } },
  practitioner: { select: { id: true, user: { select: { name: true } } } },
};

async function myPractitioner(req: Request) {
  return prisma.practitioner.findUnique({ where: { userId: req.user!.id }, select: { id: true, departmentId: true } });
}

const shape = (t: any, editable: boolean) => ({
  id: t.id, name: t.name, description: t.description, isActive: t.isActive, updatedAt: t.updatedAt,
  scope: t.practitionerId ? "PERSONAL" : "SHARED",
  department: t.department, owner: t.practitioner?.user?.name ?? null, editable,
  items: t.items.map((i: any) => ({
    id: i.id, medicationId: i.medicationId, medication: i.medication, dose: i.dose, route: i.route, frequency: i.frequency,
    durationDays: i.durationDays, quantity: i.quantity, instructions: i.instructions,
  })),
});

router.get("/", async (req, res) => {
  const all = req.query.all === "1"; // termasuk yang nonaktif (halaman kelola)
  if (req.user!.role === "ADMIN") {
    const rows = await prisma.prescriptionTemplate.findMany({ where: { practitionerId: null, ...(all ? {} : { isActive: true }) }, include, orderBy: { name: "asc" } });
    return res.json(rows.map((t) => shape(t, true)));
  }
  const me = await myPractitioner(req);
  if (!me) return res.status(403).json({ error: "Akun Anda tidak terhubung ke data dokter." });
  const rows = await prisma.prescriptionTemplate.findMany({
    where: {
      ...(all ? {} : { isActive: true }),
      OR: [
        { practitionerId: me.id },
        { practitionerId: null, isActive: true, OR: [{ departmentId: null }, ...(me.departmentId ? [{ departmentId: me.departmentId }] : [])] },
      ],
    },
    include,
    orderBy: [{ name: "asc" }],
  });
  // Paket pribadi di atas, lalu paket bersama.
  const out = rows.map((t) => shape(t, t.practitionerId === me.id)).sort((a, b) => Number(b.editable) - Number(a.editable));
  res.json(out);
});

const itemSchema = z.object({
  medicationId: z.string().uuid(),
  dose: z.string().trim().min(1, "Dosis wajib diisi.").max(60),
  route: z.string().trim().min(1, "Rute wajib diisi.").max(60),
  frequency: z.string().trim().min(1, "Frekuensi wajib diisi.").max(60),
  durationDays: z.number().int().min(1).max(365),
  quantity: z.number().int().min(1).max(10000),
  instructions: z.string().trim().max(200).optional().or(z.literal("")),
});
const templateSchema = z.object({
  name: z.string().trim().min(2, "Nama paket minimal 2 karakter.").max(100),
  description: z.string().trim().max(500).optional().or(z.literal("")),
  departmentId: z.string().uuid().optional().or(z.literal("")).nullable(), // hanya untuk paket bersama (admin)
  isActive: z.boolean().optional(),
  items: z.array(itemSchema).min(1, "Paket minimal berisi 1 obat.").max(30),
});

async function checkMedications(ids: string[]) {
  const found = await prisma.medication.findMany({ where: { id: { in: ids }, isActive: true }, select: { id: true } });
  return found.length === new Set(ids).size;
}

const itemsCreate = (items: z.infer<typeof itemSchema>[]) =>
  items.map((it, i) => ({ ...it, instructions: it.instructions || null, sortOrder: i }));

router.post("/", async (req, res) => {
  const parsed = templateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || "Data paket tidak valid." });
  const d = parsed.data;
  if (!(await checkMedications(d.items.map((i) => i.medicationId)))) return res.status(400).json({ error: "Ada obat yang tidak ditemukan atau sudah nonaktif." });

  let practitionerId: string | null = null;
  if (req.user!.role === "DOCTOR") {
    const me = await myPractitioner(req);
    if (!me) return res.status(403).json({ error: "Akun Anda tidak terhubung ke data dokter." });
    practitionerId = me.id;
  }
  const t = await prisma.prescriptionTemplate.create({
    data: {
      name: d.name, description: d.description || null, isActive: d.isActive ?? true,
      practitionerId, departmentId: practitionerId ? null : d.departmentId || null, createdById: req.user!.id,
      items: { create: itemsCreate(d.items) },
    },
    include,
  });
  await writeAudit({ req, action: "CREATE_RX_TEMPLATE", resource: "PrescriptionTemplate", resourceId: t.id, metadata: { scope: practitionerId ? "PERSONAL" : "SHARED" } });
  res.status(201).json(shape(t, true));
});

/** Paket hanya bisa diubah pemiliknya: dokter -> paket pribadinya, admin -> paket bersama. */
async function editableOrFail(req: Request, id: string) {
  const t = await prisma.prescriptionTemplate.findUnique({ where: { id } });
  if (!t) return { status: 404, error: "Paket tidak ditemukan." } as const;
  if (req.user!.role === "ADMIN") {
    if (t.practitionerId) return { status: 403, error: "Paket pribadi dokter hanya bisa diubah dokter itu." } as const;
  } else {
    const me = await myPractitioner(req);
    if (!me || t.practitionerId !== me.id) {
      await writeAudit({ req, action: "ACCESS_DENIED", resource: "PrescriptionTemplate", resourceId: id });
      return { status: 403, error: "Paket ini bukan milik Anda." } as const;
    }
  }
  return { template: t } as const;
}

router.put("/:id", async (req, res) => {
  const parsed = templateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || "Data paket tidak valid." });
  const check = await editableOrFail(req, req.params.id);
  if ("error" in check) return res.status(check.status).json({ error: check.error });
  const d = parsed.data;
  if (!(await checkMedications(d.items.map((i) => i.medicationId)))) return res.status(400).json({ error: "Ada obat yang tidak ditemukan atau sudah nonaktif." });

  const t = await prisma.$transaction(async (tx) => {
    await tx.prescriptionTemplateItem.deleteMany({ where: { templateId: check.template.id } });
    return tx.prescriptionTemplate.update({
      where: { id: check.template.id },
      data: {
        name: d.name, description: d.description || null, ...(d.isActive !== undefined && { isActive: d.isActive }),
        ...(check.template.practitionerId ? {} : { departmentId: d.departmentId || null }),
        items: { create: itemsCreate(d.items) },
      },
      include,
    });
  });
  await writeAudit({ req, action: "UPDATE_RX_TEMPLATE", resource: "PrescriptionTemplate", resourceId: t.id });
  res.json(shape(t, true));
});

router.delete("/:id", async (req, res) => {
  const check = await editableOrFail(req, req.params.id);
  if ("error" in check) return res.status(check.status).json({ error: check.error });
  await prisma.prescriptionTemplate.delete({ where: { id: check.template.id } }); // item ikut terhapus (cascade)
  await writeAudit({ req, action: "DELETE_RX_TEMPLATE", resource: "PrescriptionTemplate", resourceId: check.template.id });
  res.json({ ok: true });
});

export default router;
