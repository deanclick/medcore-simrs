import { Request, Response } from "express";
import { prisma } from "./prisma";
import { getPractitionerId } from "./practitioner";
import { writeAudit } from "../services/audit";

/** Syarat Prisma: pasien yang punya hubungan dengan dokter ini (janji temu aktif atau pernah diperiksa olehnya). */
export function doctorPatientFilter(practitionerId: string) {
  return {
    OR: [
      { appointments: { some: { practitionerId, status: { not: "CANCELLED" as const } } } },
      { encounters: { some: { practitionerId } } },
    ],
  };
}

/**
 * Untuk rute yang mengubah data kunjungan (khusus dokter): kunjungan harus ada dan milik dokter yang login.
 * Mengirim respons error sendiri dan mengembalikan null kalau ditolak.
 */
export async function ownEncounterOrFail(req: Request, res: Response, encounterId: string) {
  const encounter = await prisma.encounter.findUnique({ where: { id: encounterId } });
  if (!encounter) {
    res.status(404).json({ error: "Kunjungan tidak ditemukan." });
    return null;
  }
  const myId = await getPractitionerId(req.user!.id);
  if (!myId || encounter.practitionerId !== myId) {
    await writeAudit({ req, action: "ACCESS_DENIED", resource: "Encounter", resourceId: encounter.id });
    res.status(403).json({ error: "Kunjungan ini milik dokter lain." });
    return null;
  }
  return encounter;
}

/**
 * Cek akses ke data satu pasien (kontak keluarga, berkas).
 * Petugas & perawat: semua pasien. Dokter: hanya pasien yang terdaftar ke/pernah diperiksa olehnya.
 * Mengirim respons error sendiri dan mengembalikan null kalau ditolak.
 */
export async function patientAccessOrFail(req: Request, res: Response, patientId: string) {
  const patient = await prisma.patient.findUnique({ where: { id: patientId } });
  if (!patient) {
    res.status(404).json({ error: "Pasien tidak ditemukan." });
    return null;
  }
  if (req.user!.role === "DOCTOR") {
    const myId = await getPractitionerId(req.user!.id);
    const related = myId ? await prisma.patient.findFirst({ where: { id: patientId, ...doctorPatientFilter(myId) }, select: { id: true } }) : null;
    if (!related) {
      await writeAudit({ req, action: "ACCESS_DENIED", resource: "Patient", resourceId: patientId });
      res.status(403).json({ error: "Pasien ini bukan pasien Anda." });
      return null;
    }
  } else if (!["STAFF", "NURSE"].includes(req.user!.role)) {
    res.status(403).json({ error: "Anda tidak memiliki izin untuk data pasien ini." });
    return null;
  }
  return patient;
}
