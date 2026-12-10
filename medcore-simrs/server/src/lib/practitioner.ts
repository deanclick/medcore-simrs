import { prisma } from "./prisma";

/** ID data dokter (practitioner) milik akun login. Null kalau akun bukan dokter. */
export async function getPractitionerId(userId: string): Promise<string | null> {
  const p = await prisma.practitioner.findUnique({ where: { userId }, select: { id: true } });
  return p?.id ?? null;
}
