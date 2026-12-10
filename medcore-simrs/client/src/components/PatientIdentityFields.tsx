import { nikConsistency } from "../lib/ktp";
import { useOptions } from "../lib/options";
import OptionSelect from "./OptionSelect";

export interface IdentityForm {
  nik: string;
  name: string;
  birthPlace: string;
  dateOfBirth: string;
  gender: string;
  bloodType: string;
  religion: string;
  maritalStatus: string;
  occupation: string;
  phone: string;
  address: string;
  allergies: string;
  insuranceProvider: string;
  insurancePolicyNumber: string;
}

export const EMPTY_IDENTITY: IdentityForm = {
  nik: "", name: "", birthPlace: "", dateOfBirth: "", gender: "MALE", bloodType: "", religion: "", maritalStatus: "", occupation: "",
  phone: "", address: "", allergies: "", insuranceProvider: "", insurancePolicyNumber: "",
};

export const identityFromPatient = (p: any): IdentityForm => ({
  nik: p.nik || "", name: p.name || "", birthPlace: p.birthPlace || "", dateOfBirth: p.dateOfBirth ? String(p.dateOfBirth).slice(0, 10) : "",
  gender: p.gender || "MALE", bloodType: p.bloodType || "", religion: p.religion || "", maritalStatus: p.maritalStatus || "", occupation: p.occupation || "",
  phone: p.phone || "", address: p.address || "", allergies: p.allergies || "",
  insuranceProvider: p.insurance?.[0]?.provider || "", insurancePolicyNumber: p.insurance?.[0]?.policyNumber || "",
});

const base = "mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none focus:border-brand-500";

/** Isian identitas pasien sesuai KTP + penjamin. Semua daftar pilihan berasal dari data master. */
export default function PatientIdentityFields({ value, onChange, scanned = [], showInsurance = true }: { value: IdentityForm; onChange: (v: IdentityForm) => void; scanned?: string[]; showInsurance?: boolean }) {
  const opts = useOptions("INSURANCE", "BLOOD_TYPE", "RELIGION", "MARITAL_STATUS");
  const f = value;
  const cls = (k: keyof IdentityForm) => `${base} ${scanned.includes(k) ? "bg-brand-50 border-brand-300" : "border-slate-200"}`;
  const set = (k: keyof IdentityForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => onChange({ ...f, [k]: e.target.value });
  const nikWarn = nikConsistency(f.nik, f.dateOfBirth, f.gender);
  const isSelfPay = /umum|bayar sendiri/i.test(f.insuranceProvider);

  return (
    <div className="grid grid-cols-2 gap-3">
      <div>
        <label className="text-sm font-medium text-slate-600">NIK (16 digit)</label>
        <input className={cls("nik")} value={f.nik} onChange={(e) => onChange({ ...f, nik: e.target.value.replace(/\D/g, "").slice(0, 16) })} inputMode="numeric" maxLength={16} pattern="\d{16}" title="16 digit angka" placeholder="Kosongkan bila belum punya (bayi/WNA)" />
        {nikWarn && <p className="text-xs text-amber-600 mt-1">⚠ {nikWarn}</p>}
      </div>
      <div><label className="text-sm font-medium text-slate-600">Nama Lengkap (sesuai KTP) *</label><input required className={cls("name")} value={f.name} onChange={set("name")} /></div>
      <div><label className="text-sm font-medium text-slate-600">Tempat Lahir</label><input className={cls("birthPlace")} value={f.birthPlace} onChange={set("birthPlace")} /></div>
      <div><label className="text-sm font-medium text-slate-600">Tanggal Lahir *</label><input required type="date" className={cls("dateOfBirth")} value={f.dateOfBirth} onChange={set("dateOfBirth")} /></div>
      <div>
        <label className="text-sm font-medium text-slate-600">Jenis Kelamin *</label>
        <select className={cls("gender")} value={f.gender} onChange={set("gender")}><option value="MALE">Laki-laki</option><option value="FEMALE">Perempuan</option></select>
      </div>
      <div><label className="text-sm font-medium text-slate-600">Golongan Darah</label><OptionSelect options={opts.BLOOD_TYPE} value={f.bloodType} onChange={(v) => onChange({ ...f, bloodType: v })} placeholder="Tidak tahu" highlight={scanned.includes("bloodType")} /></div>
      <div><label className="text-sm font-medium text-slate-600">Agama</label><OptionSelect options={opts.RELIGION} value={f.religion} onChange={(v) => onChange({ ...f, religion: v })} highlight={scanned.includes("religion")} /></div>
      <div><label className="text-sm font-medium text-slate-600">Status Perkawinan</label><OptionSelect options={opts.MARITAL_STATUS} value={f.maritalStatus} onChange={(v) => onChange({ ...f, maritalStatus: v })} highlight={scanned.includes("maritalStatus")} /></div>
      <div><label className="text-sm font-medium text-slate-600">Pekerjaan</label><input className={cls("occupation")} value={f.occupation} onChange={set("occupation")} /></div>
      <div><label className="text-sm font-medium text-slate-600">Telepon / WhatsApp</label><input className={cls("phone")} inputMode="tel" value={f.phone} onChange={set("phone")} /></div>
      <div className="col-span-2"><label className="text-sm font-medium text-slate-600">Alamat</label><textarea rows={2} className={cls("address")} value={f.address} onChange={set("address")} /></div>
      <div className="col-span-2"><label className="text-sm font-medium text-slate-600">Alergi</label><input className={cls("allergies")} value={f.allergies} onChange={set("allergies")} placeholder="mis. Penisilin (kosongkan bila tidak ada)" /></div>
      {showInsurance && (
        <>
          <div><label className="text-sm font-medium text-slate-600">Penjamin / Asuransi</label><OptionSelect options={opts.INSURANCE} value={f.insuranceProvider} onChange={(v) => onChange({ ...f, insuranceProvider: v })} placeholder="Pilih penjamin" /></div>
          <div><label className="text-sm font-medium text-slate-600">No. Kartu</label><input className={cls("insurancePolicyNumber")} value={isSelfPay ? "" : f.insurancePolicyNumber} disabled={isSelfPay} onChange={set("insurancePolicyNumber")} /></div>
        </>
      )}
    </div>
  );
}
