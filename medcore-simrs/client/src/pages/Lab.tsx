import { useEffect, useState } from "react";
import { api } from "../lib/api";
import Badge from "../components/Badge";

const fmt = (d: string) => new Date(d).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });

/** Dokter melihat order dan hasil laboratorium pasien. Pengisian hasil dilakukan oleh sistem laboratorium terpisah. */
export default function Lab() {
  const [orders, setOrders] = useState<any[]>([]);
  const [q, setQ] = useState("");
  useEffect(() => { api.get("/lab/orders").then((r) => setOrders(r.data)); }, []);
  const shown = orders.filter((o) => !q || `${o.encounter.patient.name} ${o.encounter.patient.mrn}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-slate-800">Hasil Laboratorium</h1>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama / No. RM" className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500" />
      </div>
      <div className="space-y-3">
        {shown.map((o) => (
          <div key={o.id} className="card">
            <div className="flex justify-between mb-2">
              <p className="font-medium text-slate-700">{o.encounter.patient.name} ({o.encounter.patient.mrn})</p>
              <span className="text-xs text-slate-400">{fmt(o.createdAt)}</span>
            </div>
            <table className="w-full text-sm">
              <thead><tr className="text-left text-slate-400"><th>Tes</th><th>Referensi</th><th>Hasil</th></tr></thead>
              <tbody>
                {o.items.map((it: any) => (
                  <tr key={it.id} className="border-t border-slate-50">
                    <td className="py-1.5">{it.labTest.name}</td>
                    <td>{it.labTest.referenceRange} {it.labTest.unit}</td>
                    <td>
                      {it.result ? (
                        <span>{it.result.resultValue} {it.result.abnormalFlag !== "N" && <Badge tone="red">{it.result.abnormalFlag}</Badge>}</span>
                      ) : (
                        <span className="text-slate-400">Menunggu hasil</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
        {shown.length === 0 && <p className="text-slate-400">Tidak ada data laboratorium.</p>}
      </div>
    </div>
  );
}
