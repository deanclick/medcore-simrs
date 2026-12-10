import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, queueLabel } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import Badge from "../components/Badge";

const STATUS_TONE: Record<string, any> = { WAITING: "amber", CALLED: "blue", IN_CONSULTATION: "blue", COMPLETED: "green", SKIPPED: "red" };
const STATUS_ID: Record<string, string> = { WAITING: "Menunggu perawat memanggil", CALLED: "Sudah dipanggil", IN_CONSULTATION: "Sedang diperiksa", COMPLETED: "Selesai", SKIPPED: "Dilewati" };

/** Antrean milik dokter yang sedang login (server sudah memfilter). Dokter tidak memanggil pasien: itu tugas perawat. */
export default function Emr() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [queue, setQueue] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  function load() {
    api.get("/queue").then((r) => setQueue(r.data.filter((q: any) => ["WAITING", "CALLED", "IN_CONSULTATION"].includes(q.status))));
  }
  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, []);

  async function openEncounter(q: any) {
    setError(null);
    try {
      const { data: encounter } = await api.post("/encounters", { appointmentId: q.appointmentId });
      navigate(`/emr/${encounter.id}`);
    } catch (err: any) {
      setError(err.response?.data?.error || "Gagal membuka rekam medis.");
      load();
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold text-slate-800">Rekam Medis Elektronik — Pasien Saya</h1>
      <p className="text-sm text-slate-400">{user?.name}. Pasien yang didaftarkan ke Anda muncul di sini. Rekam medis bisa dibuka setelah perawat memanggil pasien.</p>
      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="card">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-slate-400 border-b border-slate-100">
              <th className="py-2">No.</th><th>Pasien</th><th>Poli</th><th>Tanda Vital (perawat)</th><th>Status</th><th></th>
            </tr>
          </thead>
          <tbody>
            {queue.map((q) => {
              const ready = ["CALLED", "IN_CONSULTATION"].includes(q.status);
              return (
                <tr key={q.id} className="border-b border-slate-50">
                  <td className="py-2.5 font-semibold">{queueLabel(q)}</td>
                  <td>{q.patient.name}</td>
                  <td>{q.department.name}</td>
                  <td className="text-xs text-slate-500">{q.triage ? `TD ${q.triage.bloodPressureSys}/${q.triage.bloodPressureDia} · ${q.triage.temperature}°C · ${q.triage.weightKg} kg` : "Belum diinput"}</td>
                  <td><Badge tone={STATUS_TONE[q.status]}>{STATUS_ID[q.status] || q.status}</Badge></td>
                  <td>
                    <button
                      disabled={!ready || !q.appointmentId}
                      onClick={() => openEncounter(q)}
                      className="rounded-lg bg-brand-600 text-white text-xs px-3 py-1.5 font-medium disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed"
                    >
                      {q.status === "IN_CONSULTATION" ? "Lanjutkan" : "Buka Rekam Medis"}
                    </button>
                  </td>
                </tr>
              );
            })}
            {queue.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-slate-400">Belum ada pasien untuk Anda hari ini.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
