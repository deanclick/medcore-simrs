import "express-async-errors";
import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import rateLimit from "express-rate-limit";

import authRoutes from "./routes/auth";
import patientRoutes from "./routes/patients";
import departmentRoutes from "./routes/departments";
import appointmentRoutes from "./routes/appointments";
import queueRoutes from "./routes/queue";
import encounterRoutes from "./routes/encounters";
import pharmacyRoutes from "./routes/pharmacy";
import labRoutes from "./routes/lab";
import portalRoutes from "./routes/portal";
import letterRoutes from "./routes/letters";
import registrationRoutes from "./routes/registration";
import optionRoutes from "./routes/options";
import adminRoutes from "./routes/admin";
import rxTemplateRoutes from "./routes/rxTemplates";
import { requireAuth } from "./middleware/auth";

const app = express();

app.use(helmet());
app.use(cors({ origin: process.env.CORS_ORIGIN || "http://localhost:5173", credentials: true }));
// Unggah berkas pasien dikirim sebagai base64 di JSON, jadi batasnya lebih besar KHUSUS di rute berkas.
// Harus dipasang sebelum express.json() global (body yang sudah dibaca tidak dibaca ulang).
const bigJson = express.json({ limit: "15mb" });
app.use(/^\/api\/patients\/[^/]+\/documents\/?$/, bigJson);
app.use(/^\/api\/portal\/documents\/?$/, bigJson);
app.use(express.json({ limit: "1mb" }));
app.use(morgan("dev"));

// Basic rate limiting on auth endpoints to slow brute-force attempts.
app.use("/api/auth/login", rateLimit({ windowMs: 15 * 60 * 1000, max: 20 }));
app.use("/api/auth/register-patient", rateLimit({ windowMs: 15 * 60 * 1000, max: 10 }));

// Akun PATIENT hanya boleh mengakses /api/auth dan /api/portal. Semua router staf diblokir untuknya.
const staffOnly: express.RequestHandler = (req, res, next) =>
  requireAuth(req, res, () => {
    if (req.user!.role === "PATIENT") return res.status(403).json({ error: "Akses khusus staf rumah sakit." });
    next();
  });
// Data klinis (pasien, antrean, RME, resep, lab, surat) hanya untuk petugas, perawat, dan dokter. ADMIN hanya mengelola data master.
const clinicalOnly: express.RequestHandler = (req, res, next) =>
  requireAuth(req, res, () => {
    if (!["STAFF", "NURSE", "DOCTOR"].includes(req.user!.role)) return res.status(403).json({ error: "Akses khusus tenaga pelayanan (petugas, perawat, dokter)." });
    next();
  });

app.get("/api/health", (_req, res) => res.json({ ok: true, service: "medcore-simrs-server" }));

app.use("/api/auth", authRoutes);
app.use("/api/options", optionRoutes); // publik: daftar label dropdown (penjamin, agama, dst.)
app.use("/api/patients", clinicalOnly, patientRoutes);
app.use("/api/departments", staffOnly, departmentRoutes);
app.use("/api/appointments", clinicalOnly, appointmentRoutes);
app.use("/api/registration", clinicalOnly, registrationRoutes);
app.use("/api/queue", clinicalOnly, queueRoutes);
app.use("/api/encounters", clinicalOnly, encounterRoutes);
app.use("/api/pharmacy", staffOnly, pharmacyRoutes);
app.use("/api/lab", staffOnly, labRoutes);
app.use("/api/letters", clinicalOnly, letterRoutes);
app.use("/api/rx-templates", staffOnly, rxTemplateRoutes);
app.use("/api/admin", staffOnly, adminRoutes);
app.use("/api/portal", portalRoutes);

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err?.type === "entity.too.large") return res.status(413).json({ error: "Data terlalu besar. Ukuran berkas maksimal 10 MB." });
  console.error(err);
  res.status(500).json({ error: "Terjadi kesalahan pada server." });
});

const PORT = Number(process.env.PORT) || 4000;
app.listen(PORT, () => {
  console.log(`MedCore SIMRS API berjalan di http://localhost:${PORT}`);
});
