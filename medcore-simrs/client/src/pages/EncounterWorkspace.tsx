import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api, downloadLetter, downloadResume, LETTER_LABEL } from "../lib/api";
import Badge from "../components/Badge";
import PrescriptionCard from "../components/PrescriptionCard";
import PatientDocuments from "../components/PatientDocuments";
import FamilyContacts from "../components/FamilyContacts";

export default function EncounterWorkspace() {
  const { encounterId } = useParams();
  const navigate = useNavigate();
  const [encounter, setEncounter] = useState<any>(null);
  const [record, setRecord] = useState({
    chiefComplaint: "", historyOfIllness: "", pastMedicalHistory: "", familyHistory: "", allergies: "",
    physicalExam: "", assessment: "", treatmentPlan: "", followUpPlan: "",
  });
  const [icdQuery, setIcdQuery] = useState("");
  const [icdResults, setIcdResults] = useState<any[]>([]);
  const [labTests, setLabTests] = useState<any[]>([]);
  const [selectedLabTests, setSelectedLabTests] = useState<string[]>([]);

  function load() {
    api.get(`/encounters/${encounterId}`).then((r) => setEncounter(r.data));
  }
  useEffect(load, [encounterId]);
  useEffect(() => {
    api.get("/lab/tests").then((r) => setLabTests(r.data));
  }, []);

  useEffect(() => {
    if (icdQuery.length < 2) return setIcdResults([]);
    const t = setTimeout(() => api.get("/encounters/icd10/search", { params: { q: icdQuery } }).then((r) => setIcdResults(r.data)), 300);
    return () => clearTimeout(t);
  }, [icdQuery]);


async function saveRecord() {
  try {
    await api.post(`/encounters/${encounterId}/medical-records`, record);
    load();
  } catch (err: any) {
    window.alert(err.response?.data?.error || "Gagal menyimpan catatan.");
  }
}

  async function addDiagnosis(code: string) {
    await api.post(`/encounters/${encounterId}/diagnoses`, { icd10Code: code, isPrimary: true });
    setIcdQuery("");
    setIcdResults([]);
    load();
  }

  async function submitLabOrder() {
    if (selectedLabTests.length === 0) return;
    await api.post("/lab/orders", { encounterId, labTestIds: selectedLabTests });
    setSelectedLabTests([]);
    load();
  }

  async function completeEncounter() {
    await api.patch(`/encounters/${encounterId}/complete`);
    navigate("/emr");
  }

  if (!encounter) return <p className="text-slate-400">Memuat...</p>;

  return (
    <div className="space-y-4 pb-10">
      <div className="card flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-slate-800">{encounter.patient.name}</h1>
          <p className="text-sm text-slate-400">{encounter.patient.mrn} · Dokter: {encounter.practitioner.user.name}</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={encounter.status === "COMPLETED" ? "green" : "amber"}>{encounter.status}</Badge>
          {encounter.status !== "COMPLETED" && (
            <button onClick={completeEncounter} className="rounded-xl bg-emerald-600 text-white text-sm px-4 py-2 font-medium">Selesaikan Kunjungan</button>
          )}
          <button
            onClick={() => downloadResume(encounter.id, encounter.patient.mrn)}
            className="rounded-xl border border-brand-200 text-brand-600 text-sm px-4 py-2 font-medium hover:bg-brand-50"
          >
            Unduh Resume
          </button>
        </div>
      </div>

      {/* Tanda vital: diinput perawat sebelum pasien dipanggil (hanya dibaca di sini) */}
      <VitalsCard triage={encounter.appointment?.queueEntry?.triage} />

      {/* Anamnesis */}
      <div className="card space-y-3">
        <p className="font-medium text-slate-700">Anamnesis & Pemeriksaan</p>
        <div className="grid grid-cols-2 gap-3">
          <TextArea label="Keluhan Utama" value={record.chiefComplaint} onChange={(v) => setRecord({ ...record, chiefComplaint: v })} />
          <TextArea label="Riwayat Penyakit Sekarang" value={record.historyOfIllness} onChange={(v) => setRecord({ ...record, historyOfIllness: v })} />
          <TextArea label="Riwayat Penyakit Dahulu" value={record.pastMedicalHistory} onChange={(v) => setRecord({ ...record, pastMedicalHistory: v })} />
          <TextArea label="Riwayat Keluarga" value={record.familyHistory} onChange={(v) => setRecord({ ...record, familyHistory: v })} />
          <TextArea label="Alergi" value={record.allergies} onChange={(v) => setRecord({ ...record, allergies: v })} />
          <TextArea label="Pemeriksaan Fisik" value={record.physicalExam} onChange={(v) => setRecord({ ...record, physicalExam: v })} />
        </div>

        <TextArea label="Assessment" value={record.assessment} onChange={(v) => setRecord({ ...record, assessment: v })} />
        <TextArea label="Rencana Terapi" value={record.treatmentPlan} onChange={(v) => setRecord({ ...record, treatmentPlan: v })} />
        <TextArea label="Rencana Tindak Lanjut" value={record.followUpPlan} onChange={(v) => setRecord({ ...record, followUpPlan: v })} />
        <button onClick={saveRecord} className="rounded-xl bg-brand-600 text-white text-sm px-4 py-2 font-medium">Simpan Catatan (baru)</button>

        <div className="pt-2 border-t border-slate-100">
          <p className="text-xs font-medium text-slate-500 mb-1">Riwayat catatan tersimpan (tidak dapat ditimpa):</p>
          {encounter.medicalRecords.map((r: any) => (
            <p key={r.id} className="text-xs text-slate-400">{new Date(r.createdAt).toLocaleString("id-ID")} — oleh {r.author.name}</p>
          ))}
        </div>
      </div>

      {/* Diagnosis */}
      <div className="card space-y-2">
        <p className="font-medium text-slate-700">Diagnosis (ICD-10)</p>
        <input value={icdQuery} onChange={(e) => setIcdQuery(e.target.value)} placeholder="Cari kode atau nama diagnosis..." className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
        {icdResults.length > 0 && (
          <div className="border border-slate-100 rounded-xl divide-y divide-slate-50 max-h-48 overflow-y-auto">
            {icdResults.map((r) => (
              <button key={r.id} onClick={() => addDiagnosis(r.code)} className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50">
                <span className="font-medium">{r.code}</span> — {r.description}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-2 pt-1">
          {encounter.diagnoses.map((d: any) => (
            <Badge key={d.id} tone="blue">{d.icd10Code.code} — {d.icd10Code.description}</Badge>
          ))}
        </div>
      </div>

      {/* Resep: bisa dari paket resep (pribadi dokter / bersama) supaya cepat */}
      <PrescriptionCard encounterId={encounter.id} prescriptions={encounter.prescriptions} disabled={encounter.status === "COMPLETED"} onSaved={load} />

      {/* Lab order */}
      <div className="card space-y-2">
        <p className="font-medium text-slate-700">Order Laboratorium</p>
        <div className="flex flex-wrap gap-2">
          {labTests.map((t) => (
            <label key={t.id} className={`text-xs rounded-lg px-2.5 py-1.5 border cursor-pointer ${selectedLabTests.includes(t.id) ? "bg-brand-50 border-brand-300 text-brand-700" : "border-slate-200 text-slate-500"}`}>
              <input
                type="checkbox"
                className="hidden"
                checked={selectedLabTests.includes(t.id)}
                onChange={(e) => setSelectedLabTests(e.target.checked ? [...selectedLabTests, t.id] : selectedLabTests.filter((id) => id !== t.id))}
              />
              {t.name}
            </label>
          ))}
        </div>
        {selectedLabTests.length > 0 && <button onClick={submitLabOrder} className="rounded-xl bg-brand-600 text-white text-sm px-4 py-2 font-medium">Kirim Order ke Laboratorium</button>}
        {encounter.labOrders.map((o: any) => (
          <p key={o.id} className="text-xs text-slate-500">
            <Badge tone={o.status === "VERIFIED" ? "green" : "amber"}>{o.status}</Badge> {o.items.map((it: any) => it.labTest.name).join(", ")}
          </p>
        ))}
      </div>

      <LettersCard encounterId={encounter.id} letters={encounter.letters || []} onChanged={load} />

      <div className="grid grid-cols-2 gap-4 items-start">
        <FamilyContacts baseUrl={`/patients/${encounter.patient.id}/contacts`} canEdit={false} />
        <PatientDocuments baseUrl={`/patients/${encounter.patient.id}/documents`} canUpload />
      </div>
    </div>
  );
}

function TextArea({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label className="text-xs font-medium text-slate-500">{label}</label>
      <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={2} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500" />
    </div>
  );
}

function VitalsCard({ triage }: { triage: any }) {
  if (!triage) return <div className="card text-sm text-amber-600">Tanda vital belum diinput perawat.</div>;
  const items: [string, any, string][] = [
    ["Tekanan darah", `${triage.bloodPressureSys}/${triage.bloodPressureDia}`, "mmHg"],
    ["Nadi", triage.heartRate, "x/menit"],
    ["Napas", triage.respiratoryRate, "x/menit"],
    ["Suhu", triage.temperature, "°C"],
    ["SpO₂", triage.spo2, "%"],
    ["Berat badan", triage.weightKg, "kg"],
    ["Tinggi badan", triage.heightCm, "cm"],
  ];
  return (
    <div className="card space-y-2">
      <div className="flex justify-between items-start">
        <p className="font-medium text-slate-700">Tanda Vital (diukur perawat)</p>
        <p className="text-xs text-slate-400">{triage.recordedBy?.name} · {new Date(triage.recordedAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}</p>
      </div>
      <div className="grid grid-cols-4 gap-3">
        {items.map(([label, value, unit]) => (
          <div key={label} className="rounded-xl bg-slate-50 px-3 py-2">
            <p className="text-xs text-slate-400">{label}</p>
            <p className="text-sm font-semibold text-slate-700">{value ?? "–"} <span className="text-xs font-normal text-slate-400">{value != null ? unit : ""}</span></p>
          </div>
        ))}
      </div>
      {triage.chiefComplaint && <p className="text-sm text-slate-600"><span className="text-slate-400">Keluhan awal (perawat): </span>{triage.chiefComplaint}</p>}
    </div>
  );
}

const field = "mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500";
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Dokter menerbitkan surat kontrol, rujukan, atau surat sakit; bisa dicetak sebagai PDF seperti resume. */
function LettersCard({ encounterId, letters, onChanged }: { encounterId: string; letters: any[]; onChanged: () => void }) {
  const [type, setType] = useState<"CONTROL" | "REFERRAL" | "SICK">("CONTROL");
  const [f, setF] = useState({ controlDate: "", reason: "", notes: "", createAppointment: true, destinationFacility: "", destinationSpecialty: "", sickStartDate: today(), sickDays: "1" });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  async function submit() {
    setError(null);
    let body: any;
    if (type === "CONTROL") body = { type, controlDate: f.controlDate, reason: f.reason || undefined, notes: f.notes || undefined, createAppointment: f.createAppointment };
    else if (type === "REFERRAL") body = { type, destinationFacility: f.destinationFacility, destinationSpecialty: f.destinationSpecialty, reason: f.reason, notes: f.notes || undefined };
    else body = { type, sickStartDate: f.sickStartDate, sickDays: Number(f.sickDays), notes: f.notes || undefined };
    if (type === "CONTROL" && !f.controlDate) return setError("Tanggal kontrol wajib diisi.");
    setSaving(true);
    try {
      const { data } = await api.post(`/encounters/${encounterId}/letters`, body);
      setF({ ...f, reason: "", notes: "" });
      onChanged();
      await downloadLetter(data.id, data.letterNumber);
    } catch (err: any) {
      setError(err.response?.data?.error || "Gagal menerbitkan surat.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card space-y-3">
      <p className="font-medium text-slate-700">Surat (Kontrol, Rujukan, Sakit)</p>
      <div className="flex gap-2">
        {(["CONTROL", "REFERRAL", "SICK"] as const).map((t) => (
          <button key={t} onClick={() => setType(t)} className={`rounded-xl px-3 py-1.5 text-xs font-medium ${type === t ? "bg-brand-600 text-white" : "bg-white border border-slate-200 text-slate-500"}`}>{LETTER_LABEL[t]}</button>
        ))}
      </div>

      {type === "CONTROL" && (
        <div className="grid grid-cols-2 gap-3">
          <div><label className="text-xs font-medium text-slate-500">Tanggal kontrol</label><input type="date" min={today()} value={f.controlDate} onChange={set("controlDate")} className={field} /></div>
          <div><label className="text-xs font-medium text-slate-500">Keperluan kontrol</label><input value={f.reason} onChange={set("reason")} placeholder="Evaluasi hasil terapi" className={field} /></div>
          <label className="col-span-2 flex items-center gap-2 text-xs text-slate-500"><input type="checkbox" checked={f.createAppointment} onChange={(e) => setF({ ...f, createAppointment: e.target.checked })} /> Buat janji temu kontrol otomatis (muncul di portal pasien)</label>
        </div>
      )}
      {type === "REFERRAL" && (
        <div className="grid grid-cols-2 gap-3">
          <div><label className="text-xs font-medium text-slate-500">Fasilitas / RS tujuan</label><input value={f.destinationFacility} onChange={set("destinationFacility")} className={field} /></div>
          <div><label className="text-xs font-medium text-slate-500">Poli / spesialis tujuan</label><input value={f.destinationSpecialty} onChange={set("destinationSpecialty")} className={field} /></div>
          <div className="col-span-2"><label className="text-xs font-medium text-slate-500">Alasan rujukan</label><textarea rows={2} value={f.reason} onChange={set("reason")} className={field} /></div>
        </div>
      )}
      {type === "SICK" && (
        <div className="grid grid-cols-2 gap-3">
          <div><label className="text-xs font-medium text-slate-500">Mulai tanggal</label><input type="date" value={f.sickStartDate} onChange={set("sickStartDate")} className={field} /></div>
          <div><label className="text-xs font-medium text-slate-500">Lama istirahat (hari)</label><input type="number" min={1} max={30} value={f.sickDays} onChange={set("sickDays")} className={field} /></div>
        </div>
      )}
      <div><label className="text-xs font-medium text-slate-500">Catatan (opsional)</label><input value={f.notes} onChange={set("notes")} className={field} /></div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button disabled={saving} onClick={submit} className="rounded-xl bg-brand-600 text-white text-sm px-4 py-2 font-medium disabled:opacity-60">{saving ? "Memproses..." : `Terbitkan & Cetak ${LETTER_LABEL[type]}`}</button>

      {letters.length > 0 && (
        <div className="pt-2 border-t border-slate-100 space-y-1">
          <p className="text-xs font-medium text-slate-500">Surat yang sudah diterbitkan (tidak dapat diubah):</p>
          {letters.map((l) => (
            <div key={l.id} className="flex justify-between text-xs text-slate-600">
              <span>{LETTER_LABEL[l.type]} · {l.letterNumber}</span>
              <button onClick={() => downloadLetter(l.id, l.letterNumber)} className="text-brand-600 font-medium">Cetak ulang</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
