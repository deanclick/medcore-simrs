import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Package, Plus, Save } from "lucide-react";
import { api } from "../lib/api";
import { useOptions } from "../lib/options";
import { RxRow, updateRow } from "../lib/rx";
import Badge from "./Badge";
import RxRowsEditor from "./RxRowsEditor";

/**
 * Resep di RME. Dokter bisa:
 *  - klik paket resep (pribadi atau bersama) -> semua obat + aturan pakai langsung terisi;
 *  - menambah obat satu-satu (pilihan dosis/rute/frekuensi/aturan pakai dari data master, boleh diketik bebas);
 *  - menyimpan resep yang sedang diisi sebagai paket pribadi baru.
 */
export default function PrescriptionCard({ encounterId, prescriptions, disabled, onSaved }: { encounterId: string; prescriptions: any[]; disabled?: boolean; onSaved: () => void }) {
  const opts = useOptions("RX_DOSE", "RX_ROUTE", "RX_FREQUENCY", "RX_INSTRUCTION");
  const [medications, setMedications] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [rows, setRows] = useState<RxRow[]>([]);
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const loadTemplates = () => api.get("/rx-templates").then((r) => setTemplates(r.data)).catch(() => setTemplates([]));
  useEffect(() => {
    api.get("/pharmacy/medications").then((r) => setMedications(r.data));
    loadTemplates();
  }, []);

  const first = (list?: string[], fallback = "") => list?.[0] ?? fallback;
  function addEmpty() {
    const base: RxRow = {
      medicationId: "", dose: first(opts.RX_DOSE, "1 tablet"), route: first(opts.RX_ROUTE, "Oral"), frequency: first(opts.RX_FREQUENCY, "1x sehari"),
      durationDays: 5, quantity: 5, instructions: first(opts.RX_INSTRUCTION), autoQty: true,
    };
    setRows([...rows, updateRow(base, {})]);
  }

  function applyTemplate(t: any) {
    const activeIds = new Set(medications.map((m) => m.id));
    const usable = t.items.filter((i: any) => activeIds.has(i.medicationId));
    const skipped = t.items.length - usable.length;
    setRows([
      ...rows,
      ...usable.map((i: any) => ({ medicationId: i.medicationId, dose: i.dose, route: i.route, frequency: i.frequency, durationDays: i.durationDays, quantity: i.quantity, instructions: i.instructions || "", autoQty: false })),
    ]);
    setMsg(skipped ? { tone: "err", text: `${skipped} obat di paket "${t.name}" sudah nonaktif dan dilewati.` } : { tone: "ok", text: `Paket "${t.name}" ditambahkan. Sesuaikan bila perlu sebelum dikirim.` });
  }

  const payload = () => rows.map(({ autoQty, ...r }) => ({ ...r, durationDays: Number(r.durationDays), quantity: Number(r.quantity) }));
  const invalid = rows.some((r) => !r.medicationId || !r.dose || !r.route || !r.frequency || !(r.durationDays > 0) || !(r.quantity > 0));

  async function submit() {
    if (!rows.length || invalid) return;
    setBusy(true);
    setMsg(null);
    try {
      await api.post("/pharmacy/prescriptions", { encounterId, items: payload() });
      setRows([]);
      setMsg({ tone: "ok", text: "Resep terkirim ke farmasi." });
      onSaved();
    } catch (e: any) {
      setMsg({ tone: "err", text: typeof e.response?.data?.error === "string" ? e.response.data.error : "Gagal mengirim resep." });
    } finally {
      setBusy(false);
    }
  }

  async function saveAsTemplate() {
    if (!rows.length || invalid) return;
    const name = window.prompt("Nama paket resep baru (paket pribadi Anda):");
    if (!name?.trim()) return;
    try {
      await api.post("/rx-templates", { name: name.trim(), items: payload() });
      setMsg({ tone: "ok", text: `Paket "${name.trim()}" disimpan. Bisa diubah di menu Paket Resep.` });
      loadTemplates();
    } catch (e: any) {
      setMsg({ tone: "err", text: e.response?.data?.error || "Gagal menyimpan paket." });
    }
  }

  const mine = templates.filter((t) => t.scope === "PERSONAL");
  const shared = templates.filter((t) => t.scope === "SHARED");

  return (
    <div className="card space-y-3">
      <div className="flex justify-between items-center">
        <p className="font-medium text-slate-700">Resep Obat</p>
        {!disabled && <button onClick={addEmpty} className="text-sm text-brand-600 font-medium flex items-center gap-1"><Plus size={14} /> Tambah Obat</button>}
      </div>

      {!disabled && (
        <div className="space-y-1.5">
          <p className="text-xs text-slate-500 flex items-center gap-1"><Package size={13} /> Paket resep (klik untuk menambahkan): <Link to="/rx-templates" className="text-brand-600 ml-1">kelola paket</Link></p>
          {templates.length === 0 && <p className="text-xs text-slate-400">Belum ada paket. Isi resep lalu klik “Simpan sebagai paket”.</p>}
          <div className="flex flex-wrap gap-1.5">
            {mine.map((t) => (
              <button key={t.id} onClick={() => applyTemplate(t)} title={t.items.map((i: any) => i.medication.name).join(", ")} className="rounded-lg border border-brand-200 bg-brand-50 text-brand-700 text-xs px-2.5 py-1 hover:bg-brand-100">{t.name}</button>
            ))}
            {shared.map((t) => (
              <button key={t.id} onClick={() => applyTemplate(t)} title={t.items.map((i: any) => i.medication.name).join(", ")} className="rounded-lg border border-slate-200 bg-white text-slate-600 text-xs px-2.5 py-1 hover:bg-slate-50">
                {t.name} <span className="text-slate-400">· {t.department?.name ?? "bersama"}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {rows.length > 0 && (
        <div className="space-y-1.5">
          <RxRowsEditor rows={rows} setRows={setRows} medications={medications} />
          <div className="flex gap-2 pt-1">
            <button disabled={busy || invalid} onClick={submit} className="rounded-xl bg-brand-600 text-white text-sm px-4 py-2 font-medium disabled:opacity-50">{busy ? "Mengirim..." : "Kirim Resep ke Farmasi"}</button>
            <button disabled={invalid} onClick={saveAsTemplate} className="rounded-xl border border-slate-200 text-slate-600 text-sm px-4 py-2 font-medium flex items-center gap-1.5 disabled:opacity-50"><Save size={14} /> Simpan sebagai paket</button>
          </div>
        </div>
      )}
      {msg && <p className={`text-xs ${msg.tone === "ok" ? "text-emerald-600" : "text-red-600"}`}>{msg.text}</p>}

      {prescriptions.map((rx: any) => (
        <div key={rx.id} className="text-xs text-slate-500 border-t border-slate-50 pt-1.5">
          <Badge tone={rx.status === "DISPENSED" ? "green" : "amber"}>{rx.status}</Badge>{" "}
          {rx.items.map((it: any) => `${it.medication.name} ${it.dose} ${it.frequency} ${it.durationDays} hr (${it.quantity})`).join("; ")}
        </div>
      ))}
    </div>
  );
}
