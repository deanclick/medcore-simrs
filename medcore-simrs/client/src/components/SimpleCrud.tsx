import { FormEvent, ReactNode, useEffect, useState } from "react";
import { Pencil, Plus, Search } from "lucide-react";
import { api } from "../lib/api";
import { useOptions } from "../lib/options";
import Badge from "./Badge";
import OptionSelect from "./OptionSelect";

export interface FieldDef {
  key: string;
  label: string;
  type?: "text" | "number" | "option"; // option = dropdown dari data master (optionGroup)
  optionGroup?: string;
  required?: boolean;
  placeholder?: string;
  help?: string;
  transform?: (v: string) => string;
}
export interface ColumnDef {
  label: string;
  render: (row: any) => ReactNode;
  className?: string;
}

const input = "mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500";

/**
 * Tabel data master sederhana: daftar, cari, tambah, ubah, aktif/nonaktif.
 * Baris tidak dihapus permanen karena bisa sudah dipakai riwayat pasien; cukup dinonaktifkan.
 */
export default function SimpleCrud({ title, description, endpoint, fields, columns, serverSearch, notice }: {
  title: string;
  description?: string;
  endpoint: string; // mis. "/admin/medications"
  fields: FieldDef[];
  columns: ColumnDef[];
  serverSearch?: boolean;
  notice?: ReactNode;
}) {
  const groups = fields.filter((f) => f.optionGroup).map((f) => f.optionGroup!);
  const opts = useOptions(...groups);
  const [rows, setRows] = useState<any[] | null>(null);
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showInactive, setShowInactive] = useState(true);

  const load = () => api.get(endpoint, { params: serverSearch && q ? { q } : undefined }).then((r) => setRows(r.data));
  useEffect(() => {
    const t = setTimeout(load, serverSearch ? 300 : 0);
    return () => clearTimeout(t);
  }, [endpoint, serverSearch ? q : ""]); // eslint-disable-line react-hooks/exhaustive-deps

  function startNew() {
    setError(null);
    setEditing(Object.fromEntries(fields.map((f) => [f.key, f.type === "number" ? "0" : ""])));
  }
  function startEdit(row: any) {
    setError(null);
    setEditing({ id: row.id, ...Object.fromEntries(fields.map((f) => [f.key, row[f.key] == null ? "" : String(row[f.key])])) });
  }

  const toBody = (src: any) => Object.fromEntries(fields.map((f) => [f.key, f.type === "number" ? Number(src[f.key] || 0) : String(src[f.key] ?? "").trim()]));

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (editing.id) await api.put(`${endpoint}/${editing.id}`, toBody(editing));
      else await api.post(endpoint, toBody(editing));
      setEditing(null);
      load();
    } catch (err: any) {
      setError(err.response?.data?.error || "Gagal menyimpan.");
    } finally {
      setSaving(false);
    }
  }

  async function toggle(row: any) {
    const verb = row.isActive ? "Nonaktifkan" : "Aktifkan kembali";
    if (!window.confirm(`${verb} data ini?`)) return;
    try {
      await api.put(`${endpoint}/${row.id}`, { isActive: !row.isActive });
      load();
    } catch (err: any) {
      window.alert(err.response?.data?.error || "Gagal mengubah status.");
    }
  }

  const filtered = (rows ?? []).filter((r) => {
    if (!showInactive && !r.isActive) return false;
    if (serverSearch || !q) return true;
    const t = q.toLowerCase();
    return fields.some((f) => String(r[f.key] ?? "").toLowerCase().includes(t));
  });

  return (
    <div className="max-w-5xl space-y-4">
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-lg font-semibold text-slate-800">{title}</h1>
          {description && <p className="text-sm text-slate-400">{description}</p>}
        </div>
        {!editing && <button onClick={startNew} className="rounded-xl bg-brand-600 text-white text-sm px-4 py-2 font-medium flex items-center gap-1.5"><Plus size={15} /> Tambah</button>}
      </div>
      {notice}

      {editing && (
        <form onSubmit={save} className="card space-y-3">
          <p className="font-medium text-slate-700 text-sm">{editing.id ? "Ubah data" : "Data baru"}</p>
          <div className="grid grid-cols-2 gap-3">
            {fields.map((f) => (
              <div key={f.key}>
                <label className="text-xs font-medium text-slate-500">{f.label}{f.required ? " *" : ""}</label>
                {f.type === "option" ? (
                  <OptionSelect options={opts[f.optionGroup!]} value={editing[f.key]} onChange={(v) => setEditing({ ...editing, [f.key]: v })} required={f.required} />
                ) : (
                  <input
                    className={input}
                    type={f.type === "number" ? "number" : "text"}
                    min={f.type === "number" ? 0 : undefined}
                    required={f.required}
                    placeholder={f.placeholder}
                    value={editing[f.key]}
                    onChange={(e) => setEditing({ ...editing, [f.key]: f.transform ? f.transform(e.target.value) : e.target.value })}
                  />
                )}
                {f.help && <p className="text-[11px] text-slate-400 mt-0.5">{f.help}</p>}
              </div>
            ))}
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button disabled={saving} className="rounded-xl bg-brand-600 text-white text-sm px-4 py-2 font-medium disabled:opacity-60">{saving ? "Menyimpan..." : "Simpan"}</button>
            <button type="button" onClick={() => setEditing(null)} className="rounded-xl border border-slate-200 text-slate-600 text-sm px-4 py-2">Batal</button>
          </div>
        </form>
      )}

      <div className="card">
        <div className="flex items-center justify-between mb-3 gap-3">
          <div className="flex items-center gap-2 bg-slate-50 rounded-xl px-3 py-2 w-80">
            <Search size={16} className="text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari..." className="bg-transparent outline-none text-sm w-full" />
          </div>
          <label className="text-xs text-slate-500 flex items-center gap-1.5"><input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> Tampilkan yang nonaktif</label>
        </div>
        {rows === null ? (
          <p className="text-sm text-slate-400">Memuat...</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-400 border-b border-slate-100">
                {columns.map((c) => <th key={c.label} className={`py-2 font-medium ${c.className ?? ""}`}>{c.label}</th>)}
                <th className="font-medium">Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id} className={`border-b border-slate-50 ${r.isActive ? "" : "text-slate-400"}`}>
                  {columns.map((c) => <td key={c.label} className={`py-2 ${c.className ?? ""}`}>{c.render(r)}</td>)}
                  <td>{r.isActive ? <Badge tone="green">Aktif</Badge> : <Badge tone="gray">Nonaktif</Badge>}</td>
                  <td className="text-right whitespace-nowrap">
                    <button onClick={() => startEdit(r)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100" title="Ubah"><Pencil size={14} /></button>
                    <button onClick={() => toggle(r)} className={`text-xs font-medium ml-1 ${r.isActive ? "text-red-500" : "text-emerald-600"}`}>{r.isActive ? "Nonaktifkan" : "Aktifkan"}</button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan={columns.length + 2} className="py-4 text-center text-slate-400">Tidak ada data.</td></tr>}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
