import { FormEvent, useState } from "react";
import { api } from "../lib/api";
import { EMPTY_VITALS, VitalForm, validateVitals, vitalsFromTriage, vitalsPayload } from "../lib/vitals";

const input = "mt-1 w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-sm outline-none focus:border-brand-500";

/** Form tanda vital + keluhan awal yang diisi PERAWAT sebelum pasien dipanggil ke dokter. */
export default function VitalsModal({ entry, onClose, onSaved }: { entry: any; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState<VitalForm>(entry.triage ? vitalsFromTriage(entry.triage) : EMPTY_VITALS);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (k: keyof VitalForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const { errors, warnings } = validateVitals(f);
    if (errors.length) return setError(errors.join("\n"));
    if (warnings.length && !window.confirm("PERINGATAN TANDA VITAL\n\n" + warnings.map((w) => `• ${w}`).join("\n") + "\n\nPeriksa kembali hasil pengukuran. Lanjutkan simpan jika nilai sudah benar.")) return;
    setSaving(true);
    try {
      await api.put(`/queue/${entry.id}/vitals`, vitalsPayload(f));
      onSaved();
    } catch (err: any) {
      setError(err.response?.data?.error || "Gagal menyimpan tanda vital.");
    } finally {
      setSaving(false);
    }
  }

  const Num = ({ k, label, step }: { k: keyof VitalForm; label: string; step?: string }) => (
    <div>
      <label className="text-xs font-medium text-slate-500">{label}</label>
      <input type="number" step={step || "1"} value={f[k]} onChange={set(k)} className={input} />
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <form onSubmit={onSubmit} className="card w-full max-w-lg space-y-3 max-h-[90vh] overflow-y-auto">
        <div>
          <h2 className="font-semibold text-slate-800">Tanda Vital — {entry.patient.name}</h2>
          <p className="text-xs text-slate-400">{entry.queueLabel} · {entry.department.name} · {entry.appointment?.practitioner?.user?.name || "-"}</p>
        </div>
        <div>
          <label className="text-xs font-medium text-slate-500">Keluhan awal (hasil tanya perawat)</label>
          <textarea rows={2} value={f.chiefComplaint} onChange={set("chiefComplaint")} className={input} />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Num k="bloodPressureSys" label="TD Sistol (mmHg) *" />
          <Num k="bloodPressureDia" label="TD Diastol (mmHg) *" />
          <Num k="temperature" label="Suhu (°C) *" step="0.1" />
          <Num k="weightKg" label="Berat badan (kg) *" step="0.1" />
          <Num k="heightCm" label="Tinggi badan (cm)" step="0.1" />
          <Num k="heartRate" label="Nadi (x/menit)" />
          <Num k="respiratoryRate" label="Napas (x/menit)" />
          <Num k="spo2" label="SpO₂ (%)" />
        </div>
        <p className="text-xs text-slate-400">* wajib diisi. Tekanan darah, suhu, dan berat badan harus ada sebelum pasien bisa dipanggil ke dokter.</p>
        {error && <p className="text-sm text-red-600 whitespace-pre-line">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 text-slate-600 text-sm px-4 py-2">Batal</button>
          <button disabled={saving} className="rounded-xl bg-brand-600 text-white text-sm px-4 py-2 font-medium disabled:opacity-60">{saving ? "Menyimpan..." : "Simpan Tanda Vital"}</button>
        </div>
      </form>
    </div>
  );
}
