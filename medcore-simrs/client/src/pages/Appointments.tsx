import { useEffect, useState } from "react";
import { api, queueLabel } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import Badge from "../components/Badge";

const STATUS_TONE: Record<string, any> = {
  SCHEDULED: "gray", CONFIRMED: "blue", WAITING: "amber", IN_CONSULTATION: "amber", COMPLETED: "green", CANCELLED: "red", NO_SHOW: "red",
};

export default function Appointments() {
  const { user } = useAuth();
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [items, setItems] = useState<any[]>([]);

  function load() {
    api.get("/appointments", { params: { date } }).then((r) => setItems(r.data));
  }
  useEffect(load, [date]);

  async function takeQueue(a: any) {
    try {
      await api.post("/queue", { patientId: a.patientId, departmentId: a.departmentId, appointmentId: a.id });
    } catch (err: any) {
      alert(err.response?.data?.error ? JSON.stringify(err.response.data.error) : "Gagal membuat antrean.");
    }
    load();
  }

  async function updateStatus(id: string, status: string) {
    await api.patch(`/appointments/${id}/status`, { status });
    load();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-slate-800">Janji Temu</h1>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
      </div>

      <div className="card">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-slate-400 border-b border-slate-100">
              <th className="py-2">Waktu</th><th>Pasien</th><th>Dokter</th><th>Departemen</th><th>Jenis</th><th>Antrean</th><th>Status</th><th></th>
            </tr>
          </thead>
          <tbody>
            {items.map((a) => (
              <tr key={a.id} className="border-b border-slate-50">
                <td className="py-2.5">{new Date(a.scheduledAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}</td>
                <td>{a.patient.name}</td>
                <td>{a.practitioner.user.name}</td>
                <td>{a.department.name}</td>
                <td>{a.type}</td>
                <td>
                  {a.queueEntry ? <span className="font-semibold text-brand-600">{queueLabel({ ...a.queueEntry, department: a.department })}</span>
                    : user?.role === "STAFF" && new Date(a.scheduledAt).toDateString() === new Date().toDateString() && ["SCHEDULED", "CONFIRMED"].includes(a.status)
                      ? <button onClick={() => takeQueue(a)} className="rounded-lg bg-brand-600 text-white text-xs px-2.5 py-1 font-medium">Buat Antrean</button>
                      : <span className="text-slate-300">—</span>}
                </td>
                <td><Badge tone={STATUS_TONE[a.status]}>{a.status}</Badge></td>
                <td>
                  <select value={a.status} onChange={(e) => updateStatus(a.id, e.target.value)} className="rounded-lg border border-slate-200 text-xs px-2 py-1">
                    {Object.keys(STATUS_TONE).map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={8} className="py-6 text-center text-slate-400">Tidak ada janji temu pada tanggal ini.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
