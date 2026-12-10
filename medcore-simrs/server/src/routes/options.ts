import { Router } from "express";
import { prisma } from "../lib/prisma";
import { isOptionGroup, OPTION_GROUP_KEYS } from "../lib/optionGroups";

/**
 * Opsi pilihan dropdown dari database (diatur admin). Publik karena dipakai juga di halaman daftar akun pasien
 * sebelum login; isinya hanya daftar label (penjamin, agama, dsb.), bukan data pasien.
 * GET /api/options?groups=INSURANCE,BLOOD_TYPE  ->  { INSURANCE: ["Umum (Bayar Sendiri)", ...], BLOOD_TYPE: [...] }
 */
const router = Router();

router.get("/", async (req, res) => {
  const requested = String(req.query.groups || "").split(",").map((g) => g.trim()).filter(Boolean);
  const groups = (requested.length ? requested : OPTION_GROUP_KEYS).filter(isOptionGroup);
  const rows = await prisma.masterOption.findMany({
    where: { group: { in: groups }, isActive: true },
    orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
    select: { group: true, label: true },
  });
  const out: Record<string, string[]> = Object.fromEntries(groups.map((g) => [g, [] as string[]]));
  for (const r of rows) out[r.group].push(r.label);
  res.json(out);
});

export default router;
