import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { signToken, requireAuth } from "../middleware/auth";
import { writeAudit } from "../services/audit";
import { createPatientWithMrn, sameBirthDate } from "../lib/patient";

const router = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post("/login", async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Email dan kata sandi wajib diisi." });
  }
  const { email, password } = parsed.data;

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.isActive) {
    return res.status(401).json({ error: "Email atau kata sandi salah." });
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    return res.status(401).json({ error: "Email atau kata sandi salah." });
  }

  const token = signToken({ id: user.id, role: user.role, name: user.name, email: user.email });

  await writeAudit({ req: { ...req, user: { id: user.id, role: user.role, name: user.name, email: user.email } } as any, action: "LOGIN", resource: "User", resourceId: user.id });

  res.json({
    token,
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  });
});


const registerSchema = z.object({
  name: z.string().trim().min(3, "Nama lengkap minimal 3 karakter.").max(120),
  nik: z.string().regex(/^\d{16}$/, "NIK harus 16 digit angka."),
  gender: z.enum(["MALE", "FEMALE"], { errorMap: () => ({ message: "Pilih jenis kelamin." }) }),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal lahir tidak valid."),
  phone: z.string().regex(/^[0-9+\-\s]{8,20}$/, "Nomor telepon tidak valid."),
  address: z.string().trim().min(5, "Alamat wajib diisi.").max(500),
  bloodType: z.string().max(5).optional().or(z.literal("")),
  allergies: z.string().max(500).optional().or(z.literal("")),
  birthPlace: z.string().trim().max(100).optional().or(z.literal("")),
  religion: z.string().trim().max(60).optional().or(z.literal("")),
  maritalStatus: z.string().trim().max(60).optional().or(z.literal("")),
  occupation: z.string().trim().max(100).optional().or(z.literal("")),
  insuranceProvider: z.string().max(100).optional().or(z.literal("")),
  insurancePolicyNumber: z.string().max(50).optional().or(z.literal("")),
  email: z.string().email("Email tidak valid."),
  password: z.string().min(8, "Kata sandi minimal 8 karakter."),
});

/**
 * Pasien mendaftar sendiri dari portal, tanpa datang ke rumah sakit.
 * No. Rekam Medis dibuat otomatis oleh sistem; pasien tidak perlu tahu atau mengetik nomor RM.
 * Kalau NIK sudah pernah didaftarkan di loket (pasien lama) dan tanggal lahir cocok, akun ditautkan ke No. RM lama itu.
 */
router.post("/register-patient", async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || "Data tidak lengkap." });
  const d = parsed.data;

  const dob = new Date(d.dateOfBirth);
  const now = new Date();
  if (Number.isNaN(dob.getTime()) || dob > now || now.getFullYear() - dob.getFullYear() > 120) {
    return res.status(400).json({ error: "Tanggal lahir tidak valid." });
  }
  if (await prisma.user.findUnique({ where: { email: d.email } })) return res.status(409).json({ error: "Email sudah dipakai." });

  const generic = "Pendaftaran tidak dapat diproses. Jika Anda sudah pernah terdaftar, masuk dengan akun Anda atau hubungi petugas pendaftaran.";
  const passwordHash = await bcrypt.hash(d.password, 10);
  const userData = { name: d.name, email: d.email, passwordHash, role: "PATIENT" as const };

  try {
    const existing = await prisma.patient.findUnique({ where: { nik: d.nik } });
    let patient;
    if (existing) {
      // Pasien lama dari loket: tautkan akun ke No. RM yang sudah ada.
      if (existing.userId || !sameBirthDate(existing.dateOfBirth, d.dateOfBirth)) return res.status(400).json({ error: generic });
      patient = await prisma.patient.update({
        where: { id: existing.id },
        data: { phone: d.phone || existing.phone, address: d.address || existing.address, user: { create: userData } },
      });
    } else {
      patient = await createPatientWithMrn({
        name: d.name,
        nik: d.nik,
        gender: d.gender,
        dateOfBirth: dob,
        birthPlace: d.birthPlace || undefined,
        religion: d.religion || undefined,
        maritalStatus: d.maritalStatus || undefined,
        occupation: d.occupation || undefined,
        phone: d.phone,
        address: d.address,
        bloodType: d.bloodType || undefined,
        allergies: d.allergies || undefined,
        insurance: d.insuranceProvider
          ? { create: [{ provider: d.insuranceProvider, policyNumber: d.insurancePolicyNumber || undefined, isPrimary: true }] }
          : undefined,
        user: { create: userData },
      });
    }
    await writeAudit({ req: { ...req, user: { id: patient.userId!, role: "PATIENT", name: d.name, email: d.email } } as any, action: "REGISTER_PATIENT_ACCOUNT", resource: "Patient", resourceId: patient.id, metadata: { mrn: patient.mrn, linkedExisting: !!existing } });
    res.status(201).json({ ok: true, mrn: patient.mrn, name: patient.name });
  } catch (e: any) {
    if (e?.code === "P2002") {
      const t = String(e?.meta?.target ?? "");
      if (t.includes("email")) return res.status(409).json({ error: "Email sudah dipakai." });
      return res.status(409).json({ error: generic });
    }
    throw e;
  }
});

router.post("/logout", requireAuth, async (req, res) => {
  await writeAudit({ req, action: "LOGOUT", resource: "User", resourceId: req.user!.id });
  res.json({ ok: true });
});

router.get("/me", requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    select: { id: true, name: true, email: true, role: true, practitioner: { select: { id: true, department: true, specialty: true } } },
  });
  res.json(user);
});

export default router;
