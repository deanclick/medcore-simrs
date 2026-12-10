import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";
import { writeAudit } from "../services/audit";
import { isOptionGroup, OPTION_GROUPS, OPTION_GROUP_KEYS } from "../lib/optionGroups";

/**
 * Data master, khusus ADMIN. Semua daftar (poli, dokter & pengguna, obat, tes lab, ICD-10, opsi pilihan)
 * disimpan di database dan diubah dari sini, bukan ditulis di kode.
 * Data yang sudah dipakai riwayat (obat, poli, dokter, ...) tidak dihapus permanen, cukup dinonaktifkan.
 */
const router = Router();
router.use(requireAuth, requireRole("ADMIN"));

const idParam = (v: string) => v;
const dupError = (e: any, what: string) => (e?.code === "P2002" ? `${what} sudah ada (nama/kode harus unik).` : null);

// ── Opsi pilihan ────────────────────────────────────────────
router.get("/options/groups", async (_req, res) => {
  const counts = await prisma.masterOption.groupBy({ by: ["group"], _count: { _all: true } });
  res.json(
    OPTION_GROUP_KEYS.map((key) => ({
      key, label: OPTION_GROUPS[key].label, usedIn: OPTION_GROUPS[key].usedIn,
      count: counts.find((c) => c.group === key)?._count._all ?? 0,
    }))
  );
});

router.get("/options", async (req, res) => {
  const group = String(req.query.group || "");
  if (!isOptionGroup(group)) return res.status(400).json({ error: "Kelompok opsi tidak dikenal." });
  res.json(await prisma.masterOption.findMany({ where: { group }, orderBy: [{ sortOrder: "asc" }, { label: "asc" }] }));
});

const optionSchema = z.object({
  group: z.string(),
  label: z.string().trim().min(1, "Label wajib diisi.").max(120),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  isActive: z.boolean().optional(),
});

router.post("/options", async (req, res) => {
  const parsed = optionSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || "Data tidak valid." });
  const d = parsed.data;
  if (!isOptionGroup(d.group)) return res.status(400).json({ error: "Kelompok opsi tidak dikenal." });
  const last = await prisma.masterOption.findFirst({ where: { group: d.group }, orderBy: { sortOrder: "desc" } });
  try {
    const row = await prisma.masterOption.create({ data: { group: d.group, label: d.label, sortOrder: d.sortOrder ?? (last?.sortOrder ?? 0) + 10, isActive: d.isActive ?? true } });
    await writeAudit({ req, action: "CREATE_OPTION", resource: "MasterOption", resourceId: row.id, metadata: { group: d.group, label: d.label } });
    res.status(201).json(row);
  } catch (e: any) {
    const msg = dupError(e, "Opsi");
    if (msg) return res.status(409).json({ error: msg });
    throw e;
  }
});

router.put("/options/:id", async (req, res) => {
  const parsed = optionSchema.omit({ group: true }).partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || "Data tidak valid." });
  try {
    const row = await prisma.masterOption.update({ where: { id: idParam(req.params.id) }, data: parsed.data });
    await writeAudit({ req, action: "UPDATE_OPTION", resource: "MasterOption", resourceId: row.id, metadata: parsed.data });
    res.json(row);
  } catch (e: any) {
    const msg = dupError(e, "Opsi");
    if (msg) return res.status(409).json({ error: msg });
    if (e?.code === "P2025") return res.status(404).json({ error: "Opsi tidak ditemukan." });
    throw e;
  }
});

/** Opsi hanya teks di data pasien (bukan relasi), jadi aman dihapus. Data lama tetap menyimpan teksnya. */
router.delete("/options/:id", async (req, res) => {
  const r = await prisma.masterOption.deleteMany({ where: { id: req.params.id } });
  if (!r.count) return res.status(404).json({ error: "Opsi tidak ditemukan." });
  await writeAudit({ req, action: "DELETE_OPTION", resource: "MasterOption", resourceId: req.params.id });
  res.json({ ok: true });
});

// ── Poli ────────────────────────────────────────────────────
const deptSchema = z.object({
  name: z.string().trim().min(2, "Nama poli wajib diisi.").max(100),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,8}$/, "Kode poli 2-8 huruf/angka, mis. GEN."),
  description: z.string().trim().max(300).optional().or(z.literal("")),
  isActive: z.boolean().optional(),
});

router.get("/departments", async (_req, res) => {
  const rows = await prisma.department.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { practitioners: true } } } });
  res.json(rows);
});

router.post("/departments", async (req, res) => {
  const parsed = deptSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || "Data tidak valid." });
  try {
    const row = await prisma.department.create({ data: { ...parsed.data, description: parsed.data.description || null } });
    await writeAudit({ req, action: "CREATE_DEPARTMENT", resource: "Department", resourceId: row.id });
    res.status(201).json(row);
  } catch (e: any) {
    const msg = dupError(e, "Poli");
    if (msg) return res.status(409).json({ error: msg });
    throw e;
  }
});

router.put("/departments/:id", async (req, res) => {
  const parsed = deptSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || "Data tidak valid." });
  try {
    const row = await prisma.department.update({ where: { id: req.params.id }, data: { ...parsed.data, ...(parsed.data.description !== undefined && { description: parsed.data.description || null }) } });
    await writeAudit({ req, action: "UPDATE_DEPARTMENT", resource: "Department", resourceId: row.id, metadata: parsed.data });
    res.json(row);
  } catch (e: any) {
    const msg = dupError(e, "Poli");
    if (msg) return res.status(409).json({ error: msg });
    if (e?.code === "P2025") return res.status(404).json({ error: "Poli tidak ditemukan." });
    throw e;
  }
});

// ── Pengguna & dokter ───────────────────────────────────────
const STAFF_ROLES = ["ADMIN", "STAFF", "NURSE", "DOCTOR"] as const;
const userBase = {
  name: z.string().trim().min(3, "Nama minimal 3 karakter.").max(120),
  email: z.string().trim().toLowerCase().email("Email tidak valid."),
  departmentId: z.string().uuid().optional().or(z.literal("")).nullable(),
  specialty: z.string().trim().max(100).optional().or(z.literal("")),
  licenseNumber: z.string().trim().max(50).optional().or(z.literal("")),
};
const createUserSchema = z.object({ ...userBase, role: z.enum(STAFF_ROLES), password: z.string().min(8, "Kata sandi minimal 8 karakter.") });
const updateUserSchema = z.object({ ...userBase, isActive: z.boolean() }).partial();

const userInclude = { practitioner: { include: { department: true } } } as const;
const shapeUser = (u: any) => ({
  id: u.id, name: u.name, email: u.email, role: u.role, isActive: u.isActive, createdAt: u.createdAt,
  practitionerId: u.practitioner?.id ?? null,
  departmentId: u.practitioner?.departmentId ?? null,
  department: u.practitioner?.department?.name ?? null,
  specialty: u.practitioner?.specialty ?? null,
  licenseNumber: u.practitioner?.licenseNumber ?? null,
});

router.get("/users", async (req, res) => {
  const role = String(req.query.role || "");
  const q = String(req.query.q || "").trim();
  const users = await prisma.user.findMany({
    where: {
      role: role && (STAFF_ROLES as readonly string[]).includes(role) ? (role as any) : { in: [...STAFF_ROLES] },
      ...(q ? { OR: [{ name: { contains: q } }, { email: { contains: q } }] } : {}),
    },
    include: userInclude,
    orderBy: [{ role: "asc" }, { name: "asc" }],
  });
  res.json(users.map(shapeUser));
});

router.post("/users", async (req, res) => {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || "Data tidak valid." });
  const d = parsed.data;
  if (d.role === "DOCTOR" && !d.departmentId) return res.status(400).json({ error: "Dokter wajib punya poli." });
  if (await prisma.user.findUnique({ where: { email: d.email } })) return res.status(409).json({ error: "Email sudah dipakai." });
  const user = await prisma.user.create({
    data: {
      name: d.name, email: d.email, role: d.role, passwordHash: await bcrypt.hash(d.password, 10),
      practitioner: d.role === "DOCTOR" ? { create: { departmentId: d.departmentId || null, specialty: d.specialty || null, licenseNumber: d.licenseNumber || null } } : undefined,
    },
    include: userInclude,
  });
  await writeAudit({ req, action: "CREATE_USER", resource: "User", resourceId: user.id, metadata: { role: d.role, email: d.email } });
  res.status(201).json(shapeUser(user));
});

router.put("/users/:id", async (req, res) => {
  const parsed = updateUserSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || "Data tidak valid." });
  const d = parsed.data;
  const found = await prisma.user.findUnique({ where: { id: req.params.id }, include: userInclude });
  if (!found || found.role === "PATIENT") return res.status(404).json({ error: "Pengguna tidak ditemukan." });
  if (found.id === req.user!.id && d.isActive === false) return res.status(400).json({ error: "Anda tidak bisa menonaktifkan akun sendiri." });
  if (d.email && d.email !== found.email && (await prisma.user.findUnique({ where: { email: d.email } }))) return res.status(409).json({ error: "Email sudah dipakai." });
  if (found.role === "DOCTOR" && d.departmentId === "") return res.status(400).json({ error: "Dokter wajib punya poli." });

  const user = await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: found.id }, data: { ...(d.name && { name: d.name }), ...(d.email && { email: d.email }), ...(d.isActive !== undefined && { isActive: d.isActive }) } });
    if (found.role === "DOCTOR") {
      const prac = { ...(d.departmentId && { departmentId: d.departmentId }), ...(d.specialty !== undefined && { specialty: d.specialty || null }), ...(d.licenseNumber !== undefined && { licenseNumber: d.licenseNumber || null }) };
      if (found.practitioner) await tx.practitioner.update({ where: { id: found.practitioner.id }, data: prac });
      else await tx.practitioner.create({ data: { userId: found.id, ...prac } });
    }
    return tx.user.findUniqueOrThrow({ where: { id: found.id }, include: userInclude });
  });
  await writeAudit({ req, action: "UPDATE_USER", resource: "User", resourceId: user.id, metadata: { ...d } });
  res.json(shapeUser(user));
});

router.post("/users/:id/reset-password", async (req, res) => {
  const parsed = z.object({ password: z.string().min(8, "Kata sandi minimal 8 karakter.") }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || "Data tidak valid." });
  const found = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!found || found.role === "PATIENT") return res.status(404).json({ error: "Pengguna tidak ditemukan." });
  await prisma.user.update({ where: { id: found.id }, data: { passwordHash: await bcrypt.hash(parsed.data.password, 10) } });
  await writeAudit({ req, action: "RESET_PASSWORD", resource: "User", resourceId: found.id });
  res.json({ ok: true });
});

// ── Obat ────────────────────────────────────────────────────
const medSchema = z.object({
  name: z.string().trim().min(2, "Nama obat wajib diisi.").max(150),
  form: z.string().trim().min(1, "Bentuk sediaan wajib diisi.").max(50),
  unit: z.string().trim().min(1, "Satuan wajib diisi.").max(30),
  pricePerUnit: z.number().int().min(0).max(100_000_000),
  isActive: z.boolean().optional(),
});
router.get("/medications", async (req, res) => {
  const q = String(req.query.q || "").trim();
  res.json(await prisma.medication.findMany({ where: q ? { name: { contains: q } } : {}, orderBy: { name: "asc" } }));
});
router.post("/medications", async (req, res) => {
  const parsed = medSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || "Data tidak valid." });
  try {
    const row = await prisma.medication.create({ data: parsed.data });
    await writeAudit({ req, action: "CREATE_MEDICATION", resource: "Medication", resourceId: row.id });
    res.status(201).json(row);
  } catch (e: any) {
    const msg = dupError(e, "Obat");
    if (msg) return res.status(409).json({ error: msg });
    throw e;
  }
});
router.put("/medications/:id", async (req, res) => {
  const parsed = medSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || "Data tidak valid." });
  try {
    const row = await prisma.medication.update({ where: { id: req.params.id }, data: parsed.data });
    await writeAudit({ req, action: "UPDATE_MEDICATION", resource: "Medication", resourceId: row.id, metadata: parsed.data });
    res.json(row);
  } catch (e: any) {
    const msg = dupError(e, "Obat");
    if (msg) return res.status(409).json({ error: msg });
    if (e?.code === "P2025") return res.status(404).json({ error: "Obat tidak ditemukan." });
    throw e;
  }
});

// ── Tes laboratorium ────────────────────────────────────────
const labSchema = z.object({
  name: z.string().trim().min(2, "Nama tes wajib diisi.").max(150),
  unit: z.string().trim().min(1, "Satuan wajib diisi.").max(30),
  referenceRange: z.string().trim().min(1, "Nilai rujukan wajib diisi.").max(60),
  price: z.number().int().min(0).max(100_000_000),
  isActive: z.boolean().optional(),
});
router.get("/lab-tests", async (_req, res) => res.json(await prisma.labTest.findMany({ orderBy: { name: "asc" } })));
router.post("/lab-tests", async (req, res) => {
  const parsed = labSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || "Data tidak valid." });
  try {
    const row = await prisma.labTest.create({ data: parsed.data });
    await writeAudit({ req, action: "CREATE_LAB_TEST", resource: "LabTest", resourceId: row.id });
    res.status(201).json(row);
  } catch (e: any) {
    const msg = dupError(e, "Tes lab");
    if (msg) return res.status(409).json({ error: msg });
    throw e;
  }
});
router.put("/lab-tests/:id", async (req, res) => {
  const parsed = labSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || "Data tidak valid." });
  try {
    const row = await prisma.labTest.update({ where: { id: req.params.id }, data: parsed.data });
    await writeAudit({ req, action: "UPDATE_LAB_TEST", resource: "LabTest", resourceId: row.id, metadata: parsed.data });
    res.json(row);
  } catch (e: any) {
    const msg = dupError(e, "Tes lab");
    if (msg) return res.status(409).json({ error: msg });
    if (e?.code === "P2025") return res.status(404).json({ error: "Tes tidak ditemukan." });
    throw e;
  }
});

// ── ICD-10 ──────────────────────────────────────────────────
const icdSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z][0-9]{2}(\.[0-9A-Z]{1,4})?$/, "Format kode ICD-10 tidak valid, mis. J00 atau K29.7."),
  description: z.string().trim().min(2, "Deskripsi wajib diisi.").max(255),
  isActive: z.boolean().optional(),
});
router.get("/icd10", async (req, res) => {
  const q = String(req.query.q || "").trim();
  const rows = await prisma.icd10Code.findMany({
    where: q ? { OR: [{ code: { contains: q } }, { description: { contains: q } }] } : {},
    orderBy: { code: "asc" },
    take: 200,
  });
  res.json(rows);
});
router.post("/icd10", async (req, res) => {
  const parsed = icdSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || "Data tidak valid." });
  try {
    const row = await prisma.icd10Code.create({ data: parsed.data });
    await writeAudit({ req, action: "CREATE_ICD10", resource: "Icd10Code", resourceId: row.id });
    res.status(201).json(row);
  } catch (e: any) {
    const msg = dupError(e, "Kode ICD-10");
    if (msg) return res.status(409).json({ error: msg });
    throw e;
  }
});
router.put("/icd10/:id", async (req, res) => {
  const parsed = icdSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || "Data tidak valid." });
  try {
    const row = await prisma.icd10Code.update({ where: { id: req.params.id }, data: parsed.data });
    await writeAudit({ req, action: "UPDATE_ICD10", resource: "Icd10Code", resourceId: row.id, metadata: parsed.data });
    res.json(row);
  } catch (e: any) {
    const msg = dupError(e, "Kode ICD-10");
    if (msg) return res.status(409).json({ error: msg });
    if (e?.code === "P2025") return res.status(404).json({ error: "Kode tidak ditemukan." });
    throw e;
  }
});

export default router;
