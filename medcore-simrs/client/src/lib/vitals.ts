/** Aturan validasi tanda vital: dipakai perawat saat input. Rentang = batas input, peringatan = skrining awal dewasa (bukan batas klinis universal). */
export interface VitalForm {
  chiefComplaint: string;
  bloodPressureSys: string;
  bloodPressureDia: string;
  heartRate: string;
  respiratoryRate: string;
  temperature: string;
  spo2: string;
  weightKg: string;
  heightCm: string;
}

export const EMPTY_VITALS: VitalForm = {
  chiefComplaint: "", bloodPressureSys: "", bloodPressureDia: "", heartRate: "", respiratoryRate: "",
  temperature: "", spo2: "", weightKg: "", heightCm: "",
};

type Key = Exclude<keyof VitalForm, "chiefComplaint">;

const RULES: { key: Key; label: string; min: number; max: number; required?: boolean; warn?: (v: number) => string | null }[] = [
  { key: "bloodPressureSys", label: "Tekanan darah sistolik", min: 20, max: 300, required: true, warn: (v) => (v < 90 ? "Sistolik rendah (<90 mmHg)." : v >= 180 ? "Sistolik sangat tinggi (>=180 mmHg)." : null) },
  { key: "bloodPressureDia", label: "Tekanan darah diastolik", min: 10, max: 200, required: true, warn: (v) => (v < 60 ? "Diastolik rendah (<60 mmHg)." : v >= 120 ? "Diastolik sangat tinggi (>=120 mmHg)." : null) },
  { key: "heartRate", label: "Nadi", min: 10, max: 300, warn: (v) => (v < 50 ? "Nadi rendah (<50 x/menit)." : v > 120 ? "Nadi tinggi (>120 x/menit)." : null) },
  { key: "respiratoryRate", label: "Frekuensi napas", min: 1, max: 100, warn: (v) => (v < 10 ? "Napas rendah (<10 x/menit)." : v > 30 ? "Napas tinggi (>30 x/menit)." : null) },
  { key: "temperature", label: "Suhu", min: 25, max: 45, required: true, warn: (v) => (v < 35 ? "Suhu rendah (<35°C)." : v >= 38 ? "Suhu tinggi (>=38°C)." : null) },
  { key: "spo2", label: "SpO₂", min: 1, max: 100, warn: (v) => (v < 92 ? "SpO₂ rendah (<92%)." : null) },
  { key: "weightKg", label: "Berat badan", min: 0.2, max: 500, required: true },
  { key: "heightCm", label: "Tinggi badan", min: 20, max: 250 },
];

export function validateVitals(f: VitalForm) {
  const errors: string[] = [];
  const warnings: string[] = [];
  for (const r of RULES) {
    const raw = f[r.key].trim();
    if (raw === "") {
      if (r.required) errors.push(`${r.label} wajib diisi.`);
      continue;
    }
    const v = Number(raw);
    if (!Number.isFinite(v) || v < r.min || v > r.max) {
      errors.push(`${r.label}: nilai ${raw} di luar rentang input yang diizinkan (${r.min}–${r.max}).`);
      continue;
    }
    const w = r.warn?.(v);
    if (w) warnings.push(`${r.label}: ${w}`);
  }
  const sys = Number(f.bloodPressureSys), dia = Number(f.bloodPressureDia);
  if (f.bloodPressureSys.trim() && f.bloodPressureDia.trim() && Number.isFinite(sys) && Number.isFinite(dia) && sys <= dia) {
    errors.push("Tekanan sistolik harus lebih tinggi daripada diastolik. Periksa kembali kedua nilai.");
  }
  return { errors, warnings };
}

export function vitalsPayload(f: VitalForm) {
  const n = (v: string) => (v.trim() === "" ? undefined : Number(v));
  return {
    chiefComplaint: f.chiefComplaint.trim() || undefined,
    bloodPressureSys: n(f.bloodPressureSys), bloodPressureDia: n(f.bloodPressureDia), heartRate: n(f.heartRate),
    respiratoryRate: n(f.respiratoryRate), temperature: n(f.temperature), spo2: n(f.spo2),
    weightKg: n(f.weightKg), heightCm: n(f.heightCm),
  };
}

export function vitalsFromTriage(t: any): VitalForm {
  const s = (v: any) => (v === null || v === undefined ? "" : String(v));
  return {
    chiefComplaint: t?.chiefComplaint ?? "", bloodPressureSys: s(t?.bloodPressureSys), bloodPressureDia: s(t?.bloodPressureDia),
    heartRate: s(t?.heartRate), respiratoryRate: s(t?.respiratoryRate), temperature: s(t?.temperature),
    spo2: s(t?.spo2), weightKg: s(t?.weightKg), heightCm: s(t?.heightCm),
  };
}
