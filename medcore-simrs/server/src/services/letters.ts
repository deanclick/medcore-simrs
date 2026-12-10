/**
 * Surat rawat jalan: Surat Kontrol, Surat Rujukan, Surat Keterangan Sakit.
 * Dibuat dokter dari kunjungan, dicetak sebagai PDF A4 (sama seperti Resume Kunjungan).
 */
import PDFDocument from "pdfkit";
import { LetterType } from "@prisma/client";
import { prisma } from "../lib/prisma";

const PREFIX: Record<LetterType, string> = { CONTROL: "SKO", REFERRAL: "RUJ", SICK: "SKS" };
export const LETTER_TITLE: Record<LetterType, string> = {
  CONTROL: "SURAT KONTROL",
  REFERRAL: "SURAT RUJUKAN",
  SICK: "SURAT KETERANGAN SAKIT",
};

async function nextLetterNumber(type: LetterType) {
  const prefix = `${PREFIX[type]}/${new Date().getFullYear()}/`;
  const last = await prisma.letter.findFirst({ where: { letterNumber: { startsWith: prefix } }, orderBy: { letterNumber: "desc" }, select: { letterNumber: true } });
  const n = last ? parseInt(last.letterNumber.slice(prefix.length), 10) || 0 : 0;
  return `${prefix}${String(n + 1).padStart(6, "0")}`;
}

export interface NewLetter {
  type: LetterType;
  encounterId: string;
  issuedById: string;
  controlDate?: Date;
  destinationFacility?: string;
  destinationSpecialty?: string;
  sickStartDate?: Date;
  sickDays?: number;
  reason?: string;
  notes?: string;
}

/** Menerbitkan surat dengan nomor surat otomatis dan unik. Diulang kalau dua surat terbit bersamaan. */
export async function createLetter(input: NewLetter) {
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      return await prisma.letter.create({ data: { ...input, letterNumber: await nextLetterNumber(input.type) } });
    } catch (e: any) {
      if (e?.code === "P2002" && attempt < 5) continue;
      throw e;
    }
  }
  throw new Error("Gagal membuat nomor surat.");
}

export const letterInclude = {
  issuedBy: { select: { name: true } },
  encounter: {
    include: {
      patient: true,
      practitioner: { include: { user: true, department: true } },
      diagnoses: { include: { icd10Code: true } },
      prescriptions: { include: { items: { include: { medication: true } } } },
      medicalRecords: { orderBy: { createdAt: "desc" as const }, take: 1 },
      appointment: { include: { queueEntry: { include: { triage: true } } } },
    },
  },
};

const fmtDate = (d: Date | string | null | undefined) => (d ? new Date(d).toLocaleDateString("id-ID", { dateStyle: "long" }) : "—");

function ageOf(dob: Date) {
  const now = new Date();
  let a = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) a--;
  return a;
}

function kv(doc: PDFKit.PDFDocument, label: string, value: string, labelWidth = 150) {
  const left = doc.page.margins.left;
  const valueWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right - labelWidth;
  doc.fontSize(10).font("Helvetica");
  const h = Math.max(doc.heightOfString(label, { width: labelWidth }), doc.heightOfString(value || "—", { width: valueWidth }));
  if (doc.y + h > doc.page.height - doc.page.margins.bottom) doc.addPage();
  const y = doc.y;
  doc.fillColor("#475569").text(label, left, y, { width: labelWidth });
  doc.fillColor("#0f172a").text(value || "—", left + labelWidth, y, { width: valueWidth });
  doc.x = left;
  doc.y = y + h + 4;
}

function heading(doc: PDFKit.PDFDocument, text: string) {
  const left = doc.page.margins.left;
  doc.x = left;
  doc.moveDown(0.5);
  doc.fontSize(10).font("Helvetica-Bold").fillColor("#1d4ed8").text(text.toUpperCase(), left, doc.y);
  doc.font("Helvetica").fillColor("#0f172a");
  doc.moveDown(0.3);
}

function paragraph(doc: PDFKit.PDFDocument, text: string) {
  doc.x = doc.page.margins.left;
  doc.fontSize(10.5).font("Helvetica").fillColor("#0f172a").text(text, { align: "justify", lineGap: 2 });
  doc.moveDown(0.5);
}

function patientBlock(doc: PDFKit.PDFDocument, p: any) {
  kv(doc, "Nama", p.name);
  kv(doc, "No. Rekam Medis", p.mrn);
  kv(doc, "Jenis Kelamin", p.gender === "MALE" ? "Laki-laki" : "Perempuan");
  kv(doc, "Tanggal Lahir / Umur", `${fmtDate(p.dateOfBirth)} (${ageOf(new Date(p.dateOfBirth))} tahun)`);
  if (p.address) kv(doc, "Alamat", p.address);
}

/** PDF surat. `letter` harus dimuat dengan `letterInclude`. */
export function generateLetterPdf(letter: any) {
  const doc = new PDFDocument({ size: "A4", margin: 56 });
  const enc = letter.encounter;
  const patient = enc.patient;
  const dr = enc.practitioner;
  const left = doc.page.margins.left;
  const right = doc.page.width - doc.page.margins.right;
  const diagnoses: string = (enc.diagnoses || []).map((d: any) => `${d.icd10Code.code} ${d.icd10Code.description}`).join("; ");
  const dept = dr.department?.name || "Rawat Jalan";

  // Kop surat
  doc.fontSize(15).font("Helvetica-Bold").fillColor("#1d4ed8").text("MedCore SIMRS", { align: "center" });
  doc.fontSize(9).font("Helvetica").fillColor("#64748b").text(`Instalasi Rawat Jalan · ${dept}`, { align: "center" });
  doc.moveDown(0.3);
  doc.moveTo(left, doc.y).lineTo(right, doc.y).strokeColor("#1d4ed8").lineWidth(1.5).stroke();
  doc.moveDown(0.8);

  doc.fontSize(14).font("Helvetica-Bold").fillColor("#0f172a").text(LETTER_TITLE[letter.type as LetterType], left, doc.y, { align: "center", underline: true });
  doc.fontSize(10).font("Helvetica").fillColor("#475569").text(`Nomor: ${letter.letterNumber}`, { align: "center" });
  doc.moveDown(1);

  if (letter.type === "CONTROL") {
    paragraph(doc, "Dengan ini diterangkan bahwa pasien berikut diminta datang kembali untuk kontrol rawat jalan:");
    patientBlock(doc, patient);
    heading(doc, "Jadwal Kontrol");
    kv(doc, "Tanggal Kontrol", fmtDate(letter.controlDate));
    kv(doc, "Poli / Dokter", `${dept} · ${dr.user.name}`);
    kv(doc, "Kunjungan Terakhir", fmtDate(enc.startedAt));
    kv(doc, "Diagnosis", diagnoses || "—");
    kv(doc, "Keperluan Kontrol", letter.reason || "Evaluasi kondisi dan terapi");
    const meds = (enc.prescriptions || []).flatMap((rx: any) => rx.items.map((it: any) => `${it.medication.name} (${it.frequency})`));
    if (meds.length) kv(doc, "Terapi Saat Ini", meds.join("; "));
    if (letter.notes) kv(doc, "Catatan", letter.notes);
    doc.moveDown(0.5);
    paragraph(doc, "Harap membawa surat ini dan kartu identitas. Nomor antrean dapat diambil lewat portal pasien pada tanggal kontrol, atau melalui loket pendaftaran.");
  } else if (letter.type === "REFERRAL") {
    doc.fontSize(10.5).font("Helvetica").fillColor("#0f172a").text(`Kepada Yth. Sejawat ${letter.destinationSpecialty}`, left, doc.y);
    doc.text(letter.destinationFacility || "");
    doc.moveDown(0.6);
    paragraph(doc, "Mohon pemeriksaan dan penanganan lebih lanjut untuk pasien berikut:");
    patientBlock(doc, patient);

    const triage = enc.appointment?.queueEntry?.triage;
    const rec = enc.medicalRecords?.[0];
    heading(doc, "Ringkasan Klinis");
    kv(doc, "Keluhan Utama", rec?.chiefComplaint || triage?.chiefComplaint || "—");
    if (rec?.historyOfIllness) kv(doc, "Riwayat Penyakit", rec.historyOfIllness);
    if (triage) {
      kv(doc, "Tanda Vital", `TD ${triage.bloodPressureSys}/${triage.bloodPressureDia} mmHg · Nadi ${triage.heartRate ?? "–"} x/mnt · Suhu ${triage.temperature}°C · SpO2 ${triage.spo2 ?? "–"}% · BB ${triage.weightKg} kg`);
    }
    if (rec?.physicalExam) kv(doc, "Pemeriksaan Fisik", rec.physicalExam);
    kv(doc, "Diagnosis", diagnoses || "—");
    const meds = (enc.prescriptions || []).flatMap((rx: any) => rx.items.map((it: any) => `${it.medication.name} ${it.dose}, ${it.frequency}`));
    kv(doc, "Terapi yang Sudah Diberikan", meds.length ? meds.join("; ") : "—");
    kv(doc, "Alergi", patient.allergies || "Tidak ada yang tercatat");
    heading(doc, "Alasan Rujukan");
    paragraph(doc, letter.reason || "—");
    if (letter.notes) kv(doc, "Catatan", letter.notes);
    paragraph(doc, "Atas perhatian dan kerja sama Sejawat, kami ucapkan terima kasih.");
  } else {
    const start = new Date(letter.sickStartDate);
    const end = new Date(start);
    end.setDate(end.getDate() + (letter.sickDays || 1) - 1);
    paragraph(doc, "Yang bertanda tangan di bawah ini, dokter pada Instalasi Rawat Jalan, menerangkan bahwa:");
    patientBlock(doc, patient);
    doc.moveDown(0.5);
    paragraph(
      doc,
      `telah diperiksa pada tanggal ${fmtDate(enc.startedAt)} dan berdasarkan hasil pemeriksaan, yang bersangkutan perlu beristirahat selama ${letter.sickDays} (${letter.sickDays}) hari, terhitung mulai tanggal ${fmtDate(start)} sampai dengan ${fmtDate(end)}.`
    );
    if (letter.notes) kv(doc, "Catatan", letter.notes);
    paragraph(doc, "Surat keterangan ini dibuat untuk dipergunakan sebagaimana mestinya. Diagnosis tidak dicantumkan demi menjaga kerahasiaan medis pasien.");
  }

  // Tanda tangan dokter
  if (doc.y > doc.page.height - 220) doc.addPage();
  doc.moveDown(1.5);
  const boxW = 190;
  const bx = right - boxW;
  const by = doc.y;
  doc.fontSize(10).font("Helvetica").fillColor("#0f172a");
  doc.text(`Diterbitkan: ${fmtDate(letter.issuedAt)}`, bx, by, { width: boxW, align: "center" });
  doc.text("Dokter Pemeriksa,", bx, doc.y, { width: boxW, align: "center" });
  doc.moveDown(4);
  doc.font("Helvetica-Bold").text(dr.user.name, bx, doc.y, { width: boxW, align: "center" });
  doc.font("Helvetica").fontSize(9).fillColor("#475569");
  if (dr.licenseNumber) doc.text(`No. STR: ${dr.licenseNumber}`, bx, doc.y, { width: boxW, align: "center" });

  doc.fontSize(8).fillColor("#94a3b8").text(
    `Dokumen dibuat oleh MedCore SIMRS dan sah setelah ditandatangani dan dibubuhi stempel oleh dokter pemeriksa. Nomor surat ${letter.letterNumber}.`,
    left,
    doc.page.height - doc.page.margins.bottom - 34,
    { width: right - left, align: "left" }
  );

  doc.end();
  return doc;
}
