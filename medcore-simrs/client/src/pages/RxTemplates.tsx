import { useEffect, useState } from "react";
import { Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { useOptions } from "../lib/options";
import { RxRow, updateRow } from "../lib/rx";
import RxRowsEditor from "../components/RxRowsEditor";
import Badge from "../components/Badge";

interface Draft { id?: string; name: string; description: string; departmentId: string; isActive: boolean; items: RxRow[] }

/**
 * Kelola paket resep.
 * Dokter: paket PRIBADI (hanya dia yang melihat & mengubah) + bisa menyalin paket bersama menjadi paket pribadi.
 * Admin : paket BERSAMA untuk semua dokter / satu poli.
 */
export default function RxTemplates() {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const opts = useOptions("RX_DOSE", "RX_ROUTE", "RX_FREQUENCY", "RX_INSTRUCTION");
  const [items, setItems] = useState<any[] | null>(null);
  const [medications, setMedications] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = () => api.get("/rx-templates", { params: { all: 1 } }).then((r) => setItems(r.data));
  useEffect(() => {
    load();
    api.get("/pharmacy/medications").then((r) => setMedications(r.data));
    if (isAdmin) api.get("/departments").then((r) => setDepartments(r.data));
  }, [isAdmin]);

  const emptyRow = (): RxRow =>
    updateRow({ medicationId: "", dose: opts.RX_DOSE?.[0] ?? "1 tablet", route: opts.RX_ROUTE?.[0] ?? "Oral", frequency: opts.RX_FREQUENCY?.[0] ?? "1x sehari", durationDays: 5, quantity: 5, instructions: opts.RX_INSTRUCTION?.[0] ?? "", autoQty: true }, {});

  const toDraft = (t: any, copy = false): Draft => ({
    id: copy ? undefined : t.id,
    name: copy ? `${t.name} (salinan)` : t.name,
    description: t.description || "",
    departmentId: copy ? "" : t.department?.id || "",
    isActive: copy ? true : t.isActive,
    items: t.items.map((i: any) => ({ medicationId: i.medicationId, dose: i.dose, route: i.route, frequency: i.frequency, durationDays: i.durationDays, quantity: i.quantity, instructions: i.instructions || "", autoQty: false })),
  });

  async function save() {
    if (!draft) return;
    setError(null);
    if (!draft.items.length) return setError("Tambahkan minimal satu obat.");
    if (draft.items.some((r) => !r.medicationId)) return setError("Pilih obat di setiap baris.");
    setSaving(true);
    const body = {
      name: draft.name, description: draft.description, isActive: draft.isActive, departmentId: isAdmin ? draft.departmentId : undefined,
      items: draft.items.map(({ autoQty, ...r }) => ({ ...r, durationDays: Number(r.durationDays), quantity: Number(r.quantity) })),
    };
    try {
      if (draft.id) await api.put(`/rx-templates/${draft.id}`, body);
      else await api.post("/rx-templates", body);
      setDraft(null);
      load();
    } catch (e: any) {
      setError(e.response?.data?.error || "Gagal menyimpan paket.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(t: any) {
    if (!window.confirm(`Hapus paket "${t.name}"? Resep yang sudah pernah dikirim tidak terpengaruh.`)) return;
    try {
      await api.delete(`/rx-templates/${t.id}`);
      load();
    } catch (e: any) {
      window.alert(e.response?.data?.error || "Gagal menghapus paket.");
    }
  }

  return (
    <div className="max-w-5xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-slate-800">{isAdmin ? "Paket Resep Bersama" : "Paket Resep Saya"}</h1>
          <p className="text-sm text-slate-400">
            {isAdmin ? "Paket yang bisa dipakai semua dokter (atau dokter satu poli). Paket pribadi dokter tidak tampil di sini." : "Paket pribadi hanya terlihat oleh Anda. Paket bersama dibuat admin; salin untuk dijadikan versi Anda."}
          </p>
        </div>
        {!draft && <button onClick={() => setDraft({ name: "", description: "", departmentId: "", isActive: true, items: [emptyRow()] })} className="rounded-xl bg-brand-600 text-white text-sm px-4 py-2 font-medium flex items-center gap-1.5"><Plus size={15} /> Paket Baru</button>}
      </div>

      {draft && (
        <div className="card space-y-3">
          <p className="font-medium text-slate-700">{draft.id ? "Ubah paket" : "Paket baru"}</p>
          <div className="grid grid-cols-3 gap-3">
            <div><label className="text-xs font-medium text-slate-500">Nama paket *</label><input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="mis. ISPA anak 10-20 kg" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></div>
            <div className={isAdmin ? "" : "col-span-2"}><label className="text-xs font-medium text-slate-500">Keterangan</label><input value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></div>
            {isAdmin && (
              <div>
                <label className="text-xs font-medium text-slate-500">Berlaku untuk</label>
                <select value={draft.departmentId} onChange={(e) => setDraft({ ...draft, departmentId: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
                  <option value="">Semua poli</option>
                  {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
            )}
          </div>
          <div className="space-y-1.5">
            <RxRowsEditor rows={draft.items} setRows={(items) => setDraft({ ...draft, items })} medications={medications} />
            <button onClick={() => setDraft({ ...draft, items: [...draft.items, emptyRow()] })} className="text-sm text-brand-600 font-medium flex items-center gap-1"><Plus size={14} /> Tambah obat</button>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={draft.isActive} onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })} /> Aktif (tampil di RME)</label>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button disabled={saving} onClick={save} className="rounded-xl bg-brand-600 text-white text-sm px-4 py-2 font-medium disabled:opacity-60">{saving ? "Menyimpan..." : "Simpan Paket"}</button>
            <button onClick={() => { setDraft(null); setError(null); }} className="rounded-xl border border-slate-200 text-slate-600 text-sm px-4 py-2">Batal</button>
          </div>
        </div>
      )}

      {items === null ? (
        <p className="text-sm text-slate-400">Memuat...</p>
      ) : items.length === 0 ? (
        <div className="card text-sm text-slate-500">Belum ada paket resep.</div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {items.map((t) => (
            <div key={t.id} className={`card space-y-2 ${t.isActive ? "" : "opacity-60"}`}>
              <div className="flex justify-between items-start gap-2">
                <div>
                  <p className="font-medium text-slate-700">{t.name}</p>
                  <div className="flex gap-1 mt-0.5">
                    <Badge tone={t.scope === "PERSONAL" ? "blue" : "gray"}>{t.scope === "PERSONAL" ? "Pribadi" : t.department ? `Bersama · ${t.department.name}` : "Bersama · semua poli"}</Badge>
                    {!t.isActive && <Badge tone="amber">Nonaktif</Badge>}
                  </div>
                </div>
                <div className="flex gap-1">
                  {!isAdmin && !t.editable && <button onClick={() => setDraft(toDraft(t, true))} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100" title="Salin jadi paket saya"><Copy size={14} /></button>}
                  {t.editable && <button onClick={() => setDraft(toDraft(t))} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100" title="Ubah"><Pencil size={14} /></button>}
                  {t.editable && <button onClick={() => remove(t)} className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600" title="Hapus"><Trash2 size={14} /></button>}
                </div>
              </div>
              {t.description && <p className="text-xs text-slate-400">{t.description}</p>}
              <ul className="text-xs text-slate-600 space-y-0.5">
                {t.items.map((i: any) => (
                  <li key={i.id}>
                    • {i.medication.name}{!i.medication.isActive && <span className="text-red-500"> (obat nonaktif)</span>} — {i.dose}, {i.frequency}, {i.durationDays} hari, {i.instructions || "-"} <span className="text-slate-400">(jml {i.quantity})</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
