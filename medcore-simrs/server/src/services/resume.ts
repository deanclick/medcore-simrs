/**
 * Resume Kunjungan (Visit Resume) generator.
 *
 * Builds a one-page PDF summary of a completed outpatient (rawat jalan)
 * encounter — patient identity, visit date, doctor/department, vital signs,
 * diagnoses, prescribed medication, lab results, and billing status — meant
 * to be printed or emailed to the patient when the visit is finished.
 */

import PDFDocument from "pdfkit";

const IDR = new Intl.NumberFormat("id-ID");

function fmtDate(d: Date | string | null | undefined) {
  if (!d) return "—";
  return new Date(d).toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short" });
}

function fmtDateOnly(d: Date | string | null | undefined) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("id-ID", { dateStyle: "long" });
}

function fmtStatus(s: string | null | undefined) {
  if (s === "IN_PROGRESS") return "Sedang berlangsung";
  if (s === "COMPLETED") return "Selesai";
  return s || "—";
}

function section(doc: PDFKit.PDFDocument, title: string) {
  const left = doc.page.margins.left;
  doc.x = left;
  doc.moveDown(0.6);
  doc.fontSize(11).fillColor("#1d4ed8").font("Helvetica-Bold").text(title.toUpperCase(), left, doc.y);
  doc.fillColor("#0f172a").font("Helvetica");
  doc
    .moveTo(left, doc.y + 2)
    .lineTo(doc.page.width - doc.page.margins.right, doc.y + 2)
    .strokeColor("#dbeafe")
    .lineWidth(1)
    .stroke();
  doc.x = left;
  doc.moveDown(0.4);
}

function row(doc: PDFKit.PDFDocument, label: string, value: string) {
  const left = doc.page.margins.left;
  const labelWidth = 150;
  const valueWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right - labelWidth;
  const y = doc.y;

  doc.fontSize(9.5).font("Helvetica").fillColor("#64748b");
  const labelH = doc.heightOfString(label, { width: labelWidth });
  const valueH = doc.heightOfString(value || "—", { width: valueWidth });
  const h = Math.max(labelH, valueH);

  // Pindah halaman dulu kalau baris tidak muat
  if (y + h > doc.page.height - doc.page.margins.bottom) {
    doc.addPage();
  }
  const yy = doc.y;

  doc.fillColor("#64748b").text(label, left, yy, { width: labelWidth });
  doc.fillColor("#0f172a").text(value || "—", left + labelWidth, yy, { width: valueWidth });

  doc.x = left;
  doc.y = yy + h + 3;
}

export function generateResumePdf(encounter: any) {
  const doc = new PDFDocument({ size: "A4", margin: 48, bufferPages: true });

  const patient = encounter.patient;
  const latestRecord = encounter.medicalRecords?.[0];
  // Tanda vital diinput perawat (triage). Data lama yang disimpan di catatan dokter dipakai sebagai cadangan.
  const vs = encounter.appointment?.queueEntry?.triage ?? latestRecord?.vitalSigns;

  // ── Header ──────────────────────────────────────────────────
  doc.fontSize(16).font("Helvetica-Bold").fillColor("#1d4ed8").text("RESUME KUNJUNGAN RAWAT JALAN", { align: "center" });
  doc.fontSize(9).font("Helvetica").fillColor("#64748b").text("MedCore SIMRS — Sistem Informasi Manajemen Rumah Sakit", { align: "center" });
  doc.moveDown(0.3);
  doc
    .moveTo(doc.page.margins.left, doc.y)
    .lineTo(doc.page.width - doc.page.margins.right, doc.y)
    .strokeColor("#1d4ed8")
    .lineWidth(1.5)
    .stroke();
  doc.moveDown(0.6);
  doc.fillColor("#0f172a");

  // ── Patient identity ─────────────────────────────────────────
  section(doc, "Identitas Pasien");
  row(doc, "Nama", patient.name);
  row(doc, "No. Rekam Medis", patient.mrn);
  row(doc, "NIK", patient.nik || "—");
  row(doc, "Jenis Kelamin / Lahir", `${patient.gender === "MALE" ? "Laki-laki" : "Perempuan"} · ${fmtDateOnly(patient.dateOfBirth)}`);
  row(doc, "Alergi", patient.allergies || "Tidak ada yang tercatat");
  row(doc, "Penjamin", patient.insurance?.[0]?.provider || "Umum (Bayar Sendiri)");

  // ── Visit info ────────────────────────────────────────────────
  section(doc, "Informasi Kunjungan");
  row(doc, "Tanggal Kunjungan", fmtDate(encounter.startedAt));
  row(doc, "Selesai", encounter.endedAt ? fmtDate(encounter.endedAt) : "—");
  row(doc, "Dokter", encounter.practitioner?.user?.name || "—");
  row(doc, "Departemen / Poli", encounter.practitioner?.department?.name || "—");
  row(doc, "Status Kunjungan", fmtStatus(encounter.status));

  // ── Clinical summary ─────────────────────────────────────────
  if (latestRecord) {
    section(doc, "Ringkasan Klinis");
    row(doc, "Keluhan Utama", latestRecord.chiefComplaint || encounter.appointment?.queueEntry?.triage?.chiefComplaint || "—");
    row(doc, "Riwayat Penyakit Sekarang", latestRecord.historyOfIllness || "—");
    row(doc, "Pemeriksaan Fisik", latestRecord.physicalExam || "—");
    row(doc, "Assessment", latestRecord.assessment || "—");
    row(doc, "Rencana Terapi", latestRecord.treatmentPlan || "—");
    row(doc, "Rencana Tindak Lanjut", latestRecord.followUpPlan || "—");
  }

  if (vs) {
    section(doc, "Tanda Vital");
    row(
      doc,
      "Tekanan Darah / Nadi",
      `${vs.bloodPressureSys ?? "–"}/${vs.bloodPressureDia ?? "–"} mmHg · ${vs.heartRate ?? "–"} x/menit`
    );
    row(doc, "Suhu / SpO2", `${vs.temperature ?? "–"}°C · ${vs.spo2 ?? "–"}%`);
    row(doc, "RR / BB / TB", `${vs.respiratoryRate ?? "–"} x/menit · ${vs.weightKg ?? "–"} kg · ${vs.heightCm ?? "–"} cm`);
  }

  // ── Diagnoses ─────────────────────────────────────────────────
  section(doc, "Diagnosis (ICD-10)");
  if (!encounter.diagnoses?.length) {
    doc.fontSize(9.5).fillColor("#94a3b8").text("Belum ada diagnosis tercatat.");
  } else {
    for (const d of encounter.diagnoses) {
      doc.fontSize(9.5).fillColor("#0f172a").text(`• ${d.icd10Code.code} — ${d.icd10Code.description}${d.isPrimary ? "  (Primer)" : ""}`);
    }
  }

  // ── Prescriptions ─────────────────────────────────────────────
  section(doc, "Resep Obat");
  const rxItems = (encounter.prescriptions || []).flatMap((rx: any) => rx.items.map((it: any) => ({ ...it, rxStatus: rx.status })));
  if (!rxItems.length) {
    doc.fontSize(9.5).fillColor("#94a3b8").text("Tidak ada resep pada kunjungan ini.");
  } else {
    for (const it of rxItems) {
      doc
        .fontSize(9.5)
        .fillColor("#0f172a")
        .text(`• ${it.medication.name} — ${it.dose}, ${it.frequency}, ${it.durationDays} hari (Qty ${it.quantity}) · ${it.instructions || ""}`.trim());
    }
  }

  // ── Lab results ───────────────────────────────────────────────
  section(doc, "Hasil Laboratorium");
  const labItems = (encounter.labOrders || []).flatMap((o: any) => o.items);
  if (!labItems.length) {
    doc.fontSize(9.5).fillColor("#94a3b8").text("Tidak ada pemeriksaan laboratorium pada kunjungan ini.");
  } else {
    for (const it of labItems) {
      const flag = it.result?.abnormalFlag && it.result.abnormalFlag !== "N" ? ` [${it.result.abnormalFlag}]` : "";
      doc
        .fontSize(9.5)
        .fillColor("#0f172a")
        .text(`• ${it.labTest.name}: ${it.result?.resultValue ?? "menunggu hasil"} ${it.labTest.unit} (ref: ${it.labTest.referenceRange})${flag}`);
    }
  }

  // ── Billing ───────────────────────────────────────────────────
  section(doc, "Ringkasan Biaya");
  if (!encounter.billItems?.length) {
    doc.fontSize(9.5).fillColor("#94a3b8").text("Belum ada tagihan tercatat untuk kunjungan ini.");
  } else {
    const total = encounter.billItems.reduce((s: number, i: any) => s + i.quantity * i.unitPrice, 0);
    for (const i of encounter.billItems) {
      doc.fontSize(9.5).fillColor("#0f172a").text(`• ${i.description} — Rp${IDR.format(i.quantity * i.unitPrice)}`);
    }
    doc.moveDown(0.2);
    doc.font("Helvetica-Bold").text(`Total: Rp${IDR.format(total)}`);
    doc.font("Helvetica");
  }

  // ── Footer ────────────────────────────────────────────────────
  doc.moveDown(1.2);
  doc
    .fontSize(8)
    .fillColor("#94a3b8")
    .text(
      `Dokumen ini dibuat otomatis oleh MedCore SIMRS pada ${fmtDate(new Date())} dan merupakan ringkasan kunjungan rawat jalan, bukan pengganti rekam medis lengkap.`,
      { align: "left" }
    );

  doc.end();
  return doc;
}
