import { FormEvent, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Check, Pencil, Trash2, X } from "lucide-react";
import { api } from "../../lib/api";
import { invalidateOptions } from "../../lib/options";
import Badge from "../../components/Badge";

/**
 * Opsi pilihan dropdown (penjamin, golongan darah, agama, hubungan keluarga, kategori berkas,
 * dosis/rute/frekuensi/aturan pakai resep, bentuk & satuan obat, jenis kunjungan).
 * Mengubah di sini langsung berlaku di semua form, tanpa mengubah kode.
 */
export default function OptionsAdmin() {
  const [groups, setGroups] = useState<any[]>([]);
  const [group, setGroup] = useState<string>("");
  const [rows, setRows] = useState<any[] | null>(null);
  const [label, setLabel] = useState("");
  const [edit, setEdit] = useState<{ id: string; label: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadGroups = () => api.get("/admin/options/groups").then((r) => {
    setGroups(r.data);
    setGroup((g) => g || r.data[0]?.key || "");
  });
  const load = () => group && api.get("/admin/options", { params: { group } }).then((r) => setRows(r.data));
  useEffect(() => { loadGroups(); }, []);
  useEffect(() => { setRows(null); load(); }, [group]); // eslint-disable-line react-hooks/exhaustive-deps

  async function run(fn: () => Promise<any>) {
    setError(null);
    try {
      await fn();
      invalidateOptions();
      await load();
      loadGroups();
    } catch (e: any) {
      setError(e.response?.data?.error || "Gagal menyimpan.");
    }
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!label.trim()) return;
    await run(() => api.post("/admin/options", { group, label: label.trim() }));
    setLabel("");
  }

  /** Tukar urutan dengan baris di atas/bawahnya. */
  async function move(i: number, dir: -1 | 1) {
    if (!rows) return;
    const j = i + dir;
    if (j < 0 || j >= rows.length) return;
    const a = rows[i];
    const b = rows[j];
    // Pastikan urutan unik dulu, lalu tukar.
    const normalized = rows.map((r, k) => ({ ...r, sortOrder: (k + 1) * 10 }));
    await run(async () => {
      await Promise.all(normalized.filter((r, k) => r.sortOrder !== rows[k].sortOrder).map((r) => api.put(`/admin/options/${r.id}`, { sortOrder: r.sortOrder })));
      await api.put(`/admin/options/${a.id}`, { sortOrder: (j + 1) * 10 });
      await api.put(`/admin/options/${b.id}`, { sortOrder: (i + 1) * 10 });
    });
  }

  const meta = groups.find((g) => g.key === group);

  return (
    <div className="max-w-5xl space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-slate-800">Opsi Pilihan</h1>
        <p className="text-sm text-slate-400">Isi daftar pilihan (dropdown) di seluruh aplikasi. Perubahan langsung berlaku tanpa mengubah kode.</p>
      </div>
      <div className="grid grid-cols-[260px_1fr] gap-4 items-start">
        <div className="card p-2 space-y-0.5">
          {groups.map((g) => (
            <button key={g.key} onClick={() => setGroup(g.key)} className={`w-full text-left rounded-lg px-3 py-2 text-sm flex justify-between ${group === g.key ? "bg-brand-50 text-brand-700 font-medium" : "text-slate-600 hover:bg-slate-50"}`}>
              <span>{g.label}</span><span className="text-xs text-slate-400">{g.count}</span>
            </button>
          ))}
        </div>
        <div className="card space-y-3">
          {meta && (
            <div>
              <p className="font-medium text-slate-700">{meta.label}</p>
              <p className="text-xs text-slate-400">Dipakai di: {meta.usedIn}. Urutan di sini = urutan di dropdown; yang paling atas jadi pilihan bawaan.</p>
            </div>
          )}
          <form onSubmit={add} className="flex gap-2">
            <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Tambah opsi baru..." className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <button className="rounded-xl bg-brand-600 text-white text-sm px-4 py-2 font-medium">Tambah</button>
          </form>
          {error && <p className="text-sm text-red-600">{error}</p>}
          {rows === null ? (
            <p className="text-sm text-slate-400">Memuat...</p>
          ) : (
            <div className="divide-y divide-slate-50">
              {rows.map((r, i) => (
                <div key={r.id} className={`flex items-center justify-between py-2 gap-2 ${r.isActive ? "" : "opacity-50"}`}>
                  {edit && edit.id === r.id ? (
                    <div className="flex gap-1 flex-1">
                      <input autoFocus value={edit.label} onChange={(e) => setEdit({ id: edit.id, label: e.target.value })} className="flex-1 rounded-lg border border-slate-200 px-2 py-1 text-sm" />
                      <button onClick={() => run(() => api.put(`/admin/options/${r.id}`, { label: edit.label })).then(() => setEdit(null))} className="p-1.5 text-emerald-600"><Check size={15} /></button>
                      <button onClick={() => setEdit(null)} className="p-1.5 text-slate-400"><X size={15} /></button>
                    </div>
                  ) : (
                    <span className="text-sm text-slate-700 flex items-center gap-2">{r.label} {!r.isActive && <Badge tone="gray">Nonaktif</Badge>} {i === 0 && r.isActive && <Badge tone="blue">Bawaan</Badge>}</span>
                  )}
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button disabled={i === 0} onClick={() => move(i, -1)} className="p-1.5 rounded text-slate-400 hover:bg-slate-100 disabled:opacity-30" title="Naik"><ArrowUp size={14} /></button>
                    <button disabled={i === rows.length - 1} onClick={() => move(i, 1)} className="p-1.5 rounded text-slate-400 hover:bg-slate-100 disabled:opacity-30" title="Turun"><ArrowDown size={14} /></button>
                    <button onClick={() => setEdit({ id: r.id, label: r.label })} className="p-1.5 rounded text-slate-400 hover:bg-slate-100" title="Ubah teks"><Pencil size={14} /></button>
                    <button onClick={() => run(() => api.put(`/admin/options/${r.id}`, { isActive: !r.isActive }))} className={`text-xs font-medium px-1.5 ${r.isActive ? "text-amber-600" : "text-emerald-600"}`}>{r.isActive ? "Sembunyikan" : "Tampilkan"}</button>
                    <button onClick={() => window.confirm(`Hapus opsi "${r.label}"? Data pasien lama yang memakai teks ini tidak berubah.`) && run(() => api.delete(`/admin/options/${r.id}`))} className="p-1.5 rounded text-slate-400 hover:bg-red-50 hover:text-red-600" title="Hapus"><Trash2 size={14} /></button>
                  </div>
                </div>
              ))}
              {rows.length === 0 && <p className="text-sm text-slate-400 py-2">Belum ada opsi.</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
