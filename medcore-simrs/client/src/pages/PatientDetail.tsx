import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api, downloadResume } from "../lib/api";
import Badge from "../components/Badge";
import { useAuth } from "../context/AuthContext";
import FamilyContacts from "../components/FamilyContacts";
import PatientDocuments from "../components/PatientDocuments";
import PatientIdentityFields, { IdentityForm, identityFromPatient } from "../components/PatientIdentityFields";

const TABS = ["Ringkasan", "Kontak Keluarga", "Berkas", "Kunjungan", "Rekam Medis", "Diagnosis", "Resep", "Laboratorium"];

export default function PatientDetail() {
  const { id } = useParams();
  const [patient, setPatient] = useState<any>(null);
  const [tab, setTab] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const { user } = useAuth();
  const isStaff = user?.role === "STAFF";
  const [edit, setEdit] = useState<IdentityForm | null>(null);
  const [editErr, setEditErr] = useState<string | null>(null);

  async function saveEdit() {
    if (!edit) return;
    setEditErr(null);
    try {
      await api.put(`/patients/${id}`, { ...edit, insurancePolicyNumber: /umum|bayar sendiri/i.test(edit.insuranceProvider) ? "" : edit.insurancePolicyNumber });
      setEdit(null);
      load();
    } catch (e: any) {
      setEditErr(typeof e.response?.data?.error === "string" ? e.response.data.error : "Gagal menyimpan data pasien.");
    }
  }

  function load() {
    api.get(`/patients/${id}`).then((r) => setPatient(r.data)).catch((e) => setError(e.response?.data?.error || "Gagal memuat data pasien."));
  }
  useEffect(load, [id]);

  if (error) return <div className="card text-sm text-red-600">{error}</div>;
  if (!patient) return <p className="text-slate-400">Memuat...</p>;

  return (
    <div className="space-y-4">
      <div className="card flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-slate-800">{patient.name}</h1>
          <p className="text-sm text-slate-400">
            {patient.mrn} · {patient.gender === "MALE" ? "Laki-laki" : "Perempuan"} · Lahir {new Date(patient.dateOfBirth).toLocaleDateString("id-ID")}
          </p>
        </div>
      </div>

      <div className="flex gap-1 border-b border-slate-200">
        {TABS.map((t, i) => (
          <button key={t} onClick={() => setTab(i)} className={`px-3 py-2 text-sm font-medium border-b-2 -mb-px ${tab === i ? "border-brand-600 text-brand-600" : "border-transparent text-slate-400"}`}>
            {t}
          </button>
        ))}
      </div>

      {tab === 0 && !edit && (
        <div className="grid grid-cols-2 gap-4 items-start">
          <div className="card space-y-2 text-sm">
            <div className="flex justify-between items-start">
              <p className="font-medium text-slate-700">Identitas</p>
              {isStaff && <button onClick={() => { setEditErr(null); setEdit(identityFromPatient(patient)); }} className="text-xs text-brand-600 font-medium">Ubah data</button>}
            </div>
            <Row label="NIK" value={patient.nik} />
            <Row label="Tempat, Tgl Lahir" value={`${patient.birthPlace ? patient.birthPlace + ", " : ""}${new Date(patient.dateOfBirth).toLocaleDateString("id-ID")}`} />
            <Row label="Agama" value={patient.religion} />
            <Row label="Status Perkawinan" value={patient.maritalStatus} />
            <Row label="Pekerjaan" value={patient.occupation} />
            <Row label="Telepon" value={patient.phone} />
            <Row label="Alamat" value={patient.address} />
          </div>
          <div className="space-y-4">
            <div className="card space-y-2 text-sm">
              <Row label="Golongan Darah" value={patient.bloodType} />
              <Row label="Alergi" value={patient.allergies || "Tidak ada"} />
              <Row label="Penjamin" value={patient.insurance?.[0] ? `${patient.insurance[0].provider}${patient.insurance[0].policyNumber ? ` · ${patient.insurance[0].policyNumber}` : ""}` : null} />
            </div>
            <div className="card space-y-1 text-sm">
              <p className="font-medium text-slate-700">Kontak darurat</p>
              {patient.contacts?.length ? (
                patient.contacts.filter((c: any) => c.isEmergency).concat(patient.contacts.filter((c: any) => !c.isEmergency)).slice(0, 2).map((c: any) => (
                  <p key={c.id} className="text-slate-600">{c.name} ({c.relationship}) · {c.phone}</p>
                ))
              ) : (
                <p className="text-amber-600">Belum ada kontak keluarga.</p>
              )}
              <button onClick={() => setTab(1)} className="text-xs text-brand-600 font-medium">Lihat semua kontak</button>
            </div>
          </div>
        </div>
      )}

      {tab === 0 && edit && (
        <div className="card space-y-3">
          <p className="font-medium text-slate-700">Ubah data pasien</p>
          <PatientIdentityFields value={edit} onChange={setEdit} />
          {editErr && <p className="text-sm text-red-600">{editErr}</p>}
          <div className="flex gap-2">
            <button onClick={saveEdit} className="rounded-xl bg-brand-600 text-white text-sm px-4 py-2 font-medium">Simpan</button>
            <button onClick={() => setEdit(null)} className="rounded-xl border border-slate-200 text-slate-600 text-sm px-4 py-2">Batal</button>
          </div>
        </div>
      )}

      {tab === 1 && <FamilyContacts baseUrl={`/patients/${patient.id}/contacts`} canEdit={isStaff} onChanged={load} />}

      {tab === 2 && <PatientDocuments baseUrl={`/patients/${patient.id}/documents`} canUpload canDeleteAll={isStaff} />}

      {tab === 3 && (
        <div className="card">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-400 border-b border-slate-100">
                <th className="py-2">Tanggal</th><th>Dokter</th><th>Departemen</th><th>Status</th><th></th>
              </tr>
            </thead>
            <tbody>
              {patient.appointments.map((a: any) => (
                <tr key={a.id} className="border-b border-slate-50">
                  <td className="py-2">{new Date(a.scheduledAt).toLocaleString("id-ID")}</td>
                  <td>{a.practitioner.user.name}</td>
                  <td>{a.department.name}</td>
                  <td><Badge tone="blue">{a.status}</Badge></td>
                  <td className="text-right">
                    {a.encounter?.status === "COMPLETED" && (
                      <button onClick={() => downloadResume(a.encounter.id, patient.mrn)} className="text-xs text-brand-600 font-medium">Unduh Resume</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 4 && (
        <div className="space-y-3">
          {patient.encounters.map((e: any) => e.appointment?.queueEntry?.triage).filter(Boolean).map((t: any) => (
            <div key={t.id} className="card text-sm">
              <p className="text-xs text-slate-400 mb-1">{new Date(t.recordedAt).toLocaleString("id-ID")} · tanda vital perawat</p>
              <p className="text-slate-600">TD {t.bloodPressureSys}/{t.bloodPressureDia} mmHg · Nadi {t.heartRate ?? "–"}x/min · Suhu {t.temperature}°C · SpO2 {t.spo2 ?? "–"}% · BB {t.weightKg} kg</p>
              {t.chiefComplaint && <p className="text-slate-500">Keluhan awal: {t.chiefComplaint}</p>}
            </div>
          ))}
          {patient.encounters.flatMap((e: any) => e.medicalRecords).map((r: any) => (
            <div key={r.id} className="card text-sm">
              <p className="text-xs text-slate-400 mb-2">{new Date(r.createdAt).toLocaleString("id-ID")}</p>
              <Row label="Keluhan Utama" value={r.chiefComplaint} />
              <Row label="Riwayat Penyakit" value={r.historyOfIllness} />
              <Row label="Pemeriksaan Fisik" value={r.physicalExam} />
              <Row label="Assessment" value={r.assessment} />
              <Row label="Rencana Terapi" value={r.treatmentPlan} />
              {r.vitalSigns && (
                <p className="text-slate-500 mt-1">
                  TD {r.vitalSigns.bloodPressureSys}/{r.vitalSigns.bloodPressureDia} mmHg · Nadi {r.vitalSigns.heartRate}x/min · Suhu {r.vitalSigns.temperature}°C · SpO2 {r.vitalSigns.spo2}%
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 5 && (
        <div className="card">
          {patient.encounters.flatMap((e: any) => e.diagnoses).map((d: any) => (
            <div key={d.id} className="flex justify-between text-sm py-2 border-b border-slate-50 last:border-0">
              <span>{d.icd10Code.code} — {d.icd10Code.description}</span>
              {d.isPrimary && <Badge tone="blue">Primer</Badge>}
            </div>
          ))}
        </div>
      )}

      {tab === 6 && (
        <div className="space-y-3">
          {patient.encounters.flatMap((e: any) => e.prescriptions).map((rx: any) => (
            <div key={rx.id} className="card text-sm">
              <div className="flex justify-between mb-2">
                <Badge tone={rx.status === "DISPENSED" ? "green" : "amber"}>{rx.status}</Badge>
              </div>
              {rx.items.map((it: any) => (
                <p key={it.id} className="text-slate-600">
                  {it.medication.name} — {it.dose}, {it.frequency}, {it.durationDays} hari (Qty {it.quantity}, diserahkan {it.dispensedQty})
                </p>
              ))}
            </div>
          ))}
        </div>
      )}

      {tab === 7 && (
        <div className="space-y-3">
          {patient.encounters.flatMap((e: any) => e.labOrders).map((o: any) => (
            <div key={o.id} className="card text-sm">
              <Badge tone={o.status === "VERIFIED" ? "green" : "amber"}>{o.status}</Badge>
              {o.items.map((it: any) => (
                <p key={it.id} className="text-slate-600 mt-1">
                  {it.labTest.name}: {it.result?.resultValue ?? "—"} {it.labTest.unit} (ref {it.labTest.referenceRange}) {it.result?.abnormalFlag && it.result.abnormalFlag !== "N" && <Badge tone="red">{it.result.abnormalFlag}</Badge>}
                </p>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: any }) {
  return (
    <p>
      <span className="text-slate-400">{label}: </span>
      <span className="text-slate-700">{value || "—"}</span>
    </p>
  );
}
