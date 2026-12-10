import { Router } from "express";
import { prisma } from "../lib/prisma";
import { requireAuth } from "../middleware/auth";

const router = Router();
router.use(requireAuth);

router.get("/", async (_req, res) => {
  const departments = await prisma.department.findMany({ where: { isActive: true }, orderBy: { name: "asc" } });
  res.json(departments);
});

router.get("/practitioners", async (req, res) => {
  const { departmentId } = req.query as Record<string, string>;
  const practitioners = await prisma.practitioner.findMany({
    where: { user: { isActive: true }, department: { isActive: true }, ...(departmentId ? { departmentId } : {}) },
    include: { user: { select: { id: true, name: true } }, department: true },
  });
  res.json(practitioners);
});

export default router;
