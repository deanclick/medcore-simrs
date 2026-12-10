import { prisma } from "./prisma";
import { startOfDay } from "./dates";

/** Label nomor antrean per poli, mis. "GEN-007". */
export function queueLabel(deptCode: string | null | undefined, n: number) {
  return `${deptCode || "ANT"}-${String(n).padStart(3, "0")}`;
}

/**
 * Membuat nomor antrean berikutnya untuk SATU POLI pada hari ini.
 * Nomor berurutan per poli (bukan global) dan reset tiap hari. Aman dari tabrakan:
 * ada unique (poli, hari, nomor) dan insert diulang bila dua pendaftar mengambil nomor yang sama.
 * Kalau janji temu itu sudah punya antrean, antrean yang ada dikembalikan (tidak dobel).
 */
export async function createQueueEntry(params: { departmentId: string; patientId: string; appointmentId?: string | null }) {
  const { departmentId, patientId, appointmentId } = params;
  if (appointmentId) {
    const existing = await prisma.queueEntry.findUnique({ where: { appointmentId } });
    if (existing) return existing;
  }
  const day = startOfDay(new Date());
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      return await prisma.$transaction(async (tx) => {
        const last = await tx.queueEntry.findFirst({ where: { departmentId, queueDate: day }, orderBy: { queueNumber: "desc" } });
        return tx.queueEntry.create({
          data: { departmentId, patientId, appointmentId: appointmentId ?? undefined, queueDate: day, queueNumber: (last?.queueNumber ?? 0) + 1, status: "WAITING" },
        });
      });
    } catch (e: any) {
      if (e?.code === "P2002" && attempt < 7) continue;
      throw e;
    }
  }
  throw new Error("Gagal membuat nomor antrean.");
}
