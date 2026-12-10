import { useEffect, useState } from "react";
import { api, queueLabel } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import Badge from "../components/Badge";
import VitalsModal from "../components/VitalsModal";

const STATUS_TONE: Record<string, any> = { WAITING: "amber", CALLED: "blue", IN_CONSULTATION: "blue", COMPLETED: "green", SKIPPED: "red" };
const STATUS_ID: Record<string, string> = { WAITING: "Menunggu", CALLED: "Dipanggil", IN_CONSULTATION: "Sedang diperiksa", COMPLETED: "Selesai", SKIPPED: "Dilewati" };

/** Antrean hari ini, nomor per poli. Perawat menginput tanda vital lalu memanggil; petugas pendaftaran hanya melihat. */
export default function Queue() {
  const { user } = useAuth();
  const isNurse = user?.role === "NURSE";
  const [departments, setDepartments] = useState<any[]>([]);
  const [practitioners, setPractitioners] = useState<any[]>([]);
  const [deptId, setDeptId] = useState("");
  const [docId, setDocId] = useState("");
  const [entries, setEntries] = useState<any[]>([]);
  const [vitalsFor, setVitalsFor] = useState<any | null>(null);

  useEffect(() => {
    api.get("/departments").then((r) => setDepartments(r.data));
  }, []);

  useEffect(() => {
    setDocId("");
    api.get("/departments/practitioners", { params: deptId ? { departmentId: deptId } : {} }).then((r) => setPractitioners(r.data));
  }, [deptId]);

  function load() {
    const params: Record<string, string> = {};
    if (deptId) params.departmentId = deptId;
    if (docId) params.practitionerId = docId;
    api.get("/queue", { params }).then((r) => setEntries(r.data));
  }
  useEffect(() => {
    load();
    const t = setInterval(load, 5000); // segarkan otomatis supaya pendaftar baru langsung muncul
    return () => clearInterval(t);
  }, [deptId, docId]);

  async function act(id: string, action: string) {
    try {
      await api.patch(`/queue/${id}/${action}`);
    } catch (err: any) {
      alert(err.response?.data?.error || "Aksi gagal.");
    }
    load();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold text-slate-800">Manajemen Antrean</h1>
          <p className="text-sm text-slate-400">{isNurse ? "Ukur dan input tanda vital pasien, lalu panggil sesuai nomor antrean. Dokter baru bisa memeriksa setelah pasien dipanggil." : "Pantau antrean hari ini. Nomor antrean dibuat per poli. Input tanda vital dan pemanggilan dilakukan oleh perawat."}</p>
        </div>
        <div className="flex gap-2">
          <select value={deptId} onChange={(e) => setDeptId(e.target.value)} className="rounded-xl border border-slate-200 px-3 py-2 text-sm">
            <option value="">Semua Poli</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <select value={docId} onChange={(e) => setDocId(e.target.value)} className="rounded-xl border border-slate-200 px-3 py-2 text-sm">
            <option value="">Semua Dokter</option>
            {practitioners.map((p) => <option key={p.id} value={p.id}>{p.user.name}</option>)}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {entries.map((q) => {
          const t = q.triage;
          const canVitals = isNurse && ["WAITING", "CALLED", "SKIPPED"].includes(q.status);
          return (
            <div key={q.id} className="card">
              <div className="flex justify-between items-start mb-2">
                <span className="text-2xl font-bold text-brand-600">{queueLabel(q)}</span>
                <Badge tone={STATUS_TONE[q.status]}>{STATUS_ID[q.status] || q.status}</Badge>
              </div>
              <p className="font-medium text-slate-700">{q.patient.name}</p>
              <p className="text-xs text-slate-400">{q.department.name}</p>
              <p className="text-xs text-slate-500 mb-2">{q.appointment?.practitioner?.user?.name || "-"}</p>
              <p className="text-xs mb-3">
                {t ? (
                  <span className="text-slate-500">TD {t.bloodPressureSys}/{t.bloodPressureDia} · Suhu {t.temperature}°C · BB {t.weightKg} kg</span>
                ) : (
                  <span className="text-amber-600">Tanda vital belum diinput</span>
                )}
              </p>
              {isNurse && (
                <div className="flex flex-wrap gap-2 text-xs">
                  {canVitals && <button onClick={() => setVitalsFor(q)} className="flex-1 rounded-lg border border-brand-200 text-brand-700 py-1.5 font-medium hover:bg-brand-50">{t ? "Ubah Vital" : "Input Vital"}</button>}
                  {["WAITING", "SKIPPED"].includes(q.status) && <button disabled={!t} title={t ? "" : "Input tanda vital dulu"} onClick={() => act(q.id, "call")} className="flex-1 rounded-lg bg-brand-600 text-white py-1.5 font-medium disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed">Panggil</button>}
                  {q.status === "CALLED" && <button onClick={() => act(q.id, "call")} className="flex-1 rounded-lg bg-brand-100 text-brand-700 py-1.5 font-medium">Panggil Ulang</button>}
                  {["WAITING", "CALLED"].includes(q.status) && <button onClick={() => act(q.id, "skip")} className="flex-1 rounded-lg bg-slate-100 text-slate-600 py-1.5 font-medium">Lewati</button>}
                </div>
              )}
            </div>
          );
        })}
        {entries.length === 0 && <p className="text-slate-400 col-span-full">Tidak ada antrean hari ini.</p>}
      </div>

      {vitalsFor && <VitalsModal entry={vitalsFor} onClose={() => setVitalsFor(null)} onSaved={() => { setVitalsFor(null); load(); }} />}
    </div>
  );
}
