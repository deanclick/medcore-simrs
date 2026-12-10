import { Router } from "express";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";
import { writeAudit } from "../services/audit";
import { getPractitionerId } from "../lib/practitioner";
import { generateLetterPdf, letterInclude } from "../services/letters";

const router = Router();
router.use(requireAuth);

/** Cetak surat (PDF). Dokter hanya untuk suratnya sendiri; petugas dan perawat boleh membantu mencetak. */
router.get("/:id/pdf", requireRole("DOCTOR", "STAFF", "NURSE"), async (req, res) => {
  const letter = await prisma.letter.findUnique({ where: { id: req.params.id }, include: letterInclude });
  if (!letter) return res.status(404).json({ error: "Surat tidak ditemukan." });

  if (req.user!.role === "DOCTOR") {
    const myId = await getPractitionerId(req.user!.id);
    if (!myId || letter.encounter.practitionerId !== myId) {
      await writeAudit({ req, action: "ACCESS_DENIED", resource: "Letter", resourceId: letter.id });
      return res.status(403).json({ error: "Surat ini milik dokter lain." });
    }
  }

  await writeAudit({ req, action: "PRINT_LETTER", resource: "Letter", resourceId: letter.id, metadata: { type: letter.type } });
  const safe = letter.letterNumber.replace(/\//g, "-");
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${safe}.pdf"`);
  generateLetterPdf(letter).pipe(res);
});

export default router;
