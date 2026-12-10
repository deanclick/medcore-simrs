import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

/** Nomor RM berikutnya, mis. MR-2026-000123 (dibuat server, tidak pernah dari klien atau diketik pasien). */
async function nextMrn(): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `MR-${year}-`;
  const last = await prisma.patient.findFirst({ where: { mrn: { startsWith: prefix } }, orderBy: { mrn: "desc" }, select: { mrn: true } });
  const n = last ? parseInt(last.mrn.slice(prefix.length), 10) || 0 : 0;
  return `${prefix}${String(n + 1).padStart(6, "0")}`;
}

/** Membuat pasien dengan No. RM otomatis. Diulang kalau dua pendaftaran bersamaan mendapat nomor yang sama. */
export async function createPatientWithMrn(data: Omit<Prisma.PatientCreateInput, "mrn">) {
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      return await prisma.patient.create({ data: { ...data, mrn: await nextMrn() } });
    } catch (e: any) {
      const target = String(e?.meta?.target ?? "");
      if (e?.code === "P2002" && target.includes("mrn") && attempt < 5) continue;
      throw e;
    }
  }
  throw new Error("Gagal membuat nomor rekam medis.");
}

/** Cocokkan tanggal lahir "YYYY-MM-DD" dengan data tersimpan (UTC maupun lokal, supaya tidak meleset sehari). */
export function sameBirthDate(stored: Date, iso: string) {
  const local = `${stored.getFullYear()}-${String(stored.getMonth() + 1).padStart(2, "0")}-${String(stored.getDate()).padStart(2, "0")}`;
  return iso === stored.toISOString().slice(0, 10) || iso === local;
}
