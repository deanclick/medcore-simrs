import { useEffect, useState } from "react";
import { Pencil, Phone, Plus, Star, Trash2 } from "lucide-react";
import { api } from "../lib/api";
import { useOptions } from "../lib/options";
import OptionSelect from "./OptionSelect";

export interface ContactForm {
  id?: string;
  name: string;
  relationship: string;
  phone: string;
  address: string;
  isEmergency: boolean;
  notes: string;
}
export const EMPTY_CONTACT: ContactForm = { name: "", relationship: "", phone: "", address: "", isEmergency: false, notes: "" };

const input = "mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500";

/** Form satu kontak keluarga. Hubungan keluarga diambil dari data master RELATIONSHIP. */
export function ContactEditor({ value, onSave, onCancel, saving, error }: { value: ContactForm; onSave: (c: ContactForm) => void; onCancel: () => void; saving?: boolean; error?: string | null }) {
  const opts = useOptions("RELATIONSHIP");
  const [f, setF] = useState<ContactForm>(value);
  const set = (k: keyof ContactForm) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="rounded-xl border border-slate-200 p-3 space-y-2 bg-slate-50/60">
      <div className="grid grid-cols-2 gap-2">
        <div><label className="text-xs font-medium text-slate-500">Nama *</label><input className={input} value={f.name} onChange={set("name")} /></div>
        <div><label className="text-xs font-medium text-slate-500">Hubungan *</label><OptionSelect options={opts.RELATIONSHIP} value={f.relationship} onChange={(v) => setF({ ...f, relationship: v })} placeholder="Pilih hubungan" /></div>
        <div><label className="text-xs font-medium text-slate-500">No. Telepon / WA *</label><input className={input} inputMode="tel" value={f.phone} onChange={set("phone")} /></div>
        <div><label className="text-xs font-medium text-slate-500">Alamat (jika beda)</label><input className={input} value={f.address} onChange={set("address")} /></div>
        <div className="col-span-2"><label className="text-xs font-medium text-slate-500">Catatan</label><input className={input} value={f.notes} onChange={set("notes")} placeholder="mis. penanggung jawab biaya, bisa dihubungi malam" /></div>
      </div>
      <label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={f.isEmergency} onChange={(e) => setF({ ...f, isEmergency: e.target.checked })} /> Jadikan kontak darurat utama</label>
      {error && <p className="text-xs text-red-600">{error}</p>}
      <div className="flex gap-2 justify-end">
        <button type="button" onClick={onCancel} className="rounded-lg border border-slate-200 text-slate-600 text-xs px-3 py-1.5">Batal</button>
        <button
          type="button"
          disabled={saving || !f.name.trim() || !f.relationship || !f.phone.trim()}
          onClick={() => onSave(f)}
          className="rounded-lg bg-brand-600 text-white text-xs px-3 py-1.5 font-medium disabled:opacity-50"
        >
          {saving ? "Menyimpan..." : "Simpan Kontak"}
        </button>
      </div>
    </div>
  );
}

export function ContactRow({ c, onEdit, onDelete }: { c: ContactForm; onEdit?: () => void; onDelete?: () => void }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2 border-b border-slate-50 last:border-0 text-sm">
      <div>
        <p className="font-medium text-slate-700 flex items-center gap-1.5">
          {c.name} <span className="text-slate-400 font-normal">· {c.relationship}</span>
          {c.isEmergency && <span className="badge bg-red-50 text-red-700"><Star size={11} /> Kontak darurat</span>}
        </p>
        <p className="text-slate-500 flex items-center gap-1"><Phone size={12} /> {c.phone}{c.address ? ` · ${c.address}` : ""}</p>
        {c.notes && <p className="text-xs text-slate-400">{c.notes}</p>}
      </div>
      {(onEdit || onDelete) && (
        <div className="flex gap-1 shrink-0">
          {onEdit && <button type="button" onClick={onEdit} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600" title="Ubah"><Pencil size={14} /></button>}
          {onDelete && <button type="button" onClick={onDelete} className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600" title="Hapus"><Trash2 size={14} /></button>}
        </div>
      )}
    </div>
  );
}

const toForm = (c: any): ContactForm => ({ id: c.id, name: c.name, relationship: c.relationship, phone: c.phone, address: c.address || "", isEmergency: !!c.isEmergency, notes: c.notes || "" });

/**
 * Daftar kontak keluarga yang tersimpan di server.
 * baseUrl: "/patients/:id/contacts" (petugas) atau "/portal/contacts" (pasien).
 */
export default function FamilyContacts({ baseUrl, canEdit, title = "Kontak Keluarga / Penanggung Jawab", onChanged }: { baseUrl: string; canEdit: boolean; title?: string; onChanged?: () => void }) {
  const [items, setItems] = useState<ContactForm[] | null>(null);
  const [editing, setEditing] = useState<ContactForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = () => api.get(baseUrl).then((r) => setItems(r.data.map(toForm))).catch((e) => setError(e.response?.data?.error || "Gagal memuat kontak."));
  useEffect(() => { load(); }, [baseUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  async function save(c: ContactForm) {
    setSaving(true);
    setError(null);
    const body = { name: c.name, relationship: c.relationship, phone: c.phone, address: c.address, isEmergency: c.isEmergency, notes: c.notes };
    try {
      if (c.id) await api.put(`${baseUrl}/${c.id}`, body);
      else await api.post(baseUrl, body);
      setEditing(null);
      load();
      onChanged?.();
    } catch (e: any) {
      setError(e.response?.data?.error || "Gagal menyimpan kontak.");
    } finally {
      setSaving(false);
    }
  }
  async function remove(c: ContactForm) {
    if (!window.confirm(`Hapus kontak ${c.name}?`)) return;
    try {
      await api.delete(`${baseUrl}/${c.id}`);
      load();
      onChanged?.();
    } catch (e: any) {
      setError(e.response?.data?.error || "Gagal menghapus kontak.");
    }
  }

  return (
    <div className="card space-y-2">
      <div className="flex justify-between items-center">
        <p className="font-medium text-slate-700 text-sm">{title}</p>
        {canEdit && !editing && <button onClick={() => { setError(null); setEditing({ ...EMPTY_CONTACT }); }} className="text-sm text-brand-600 font-medium flex items-center gap-1"><Plus size={14} /> Tambah</button>}
      </div>
      {editing && <ContactEditor value={editing} onSave={save} onCancel={() => setEditing(null)} saving={saving} error={error} />}
      {!editing && error && <p className="text-xs text-red-600">{error}</p>}
      {items === null ? (
        <p className="text-sm text-slate-400">Memuat...</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-slate-400">Belum ada kontak keluarga.{canEdit ? " Tambahkan minimal satu kontak darurat." : ""}</p>
      ) : (
        items.map((c) => <ContactRow key={c.id} c={c} onEdit={canEdit ? () => { setError(null); setEditing(c); } : undefined} onDelete={canEdit ? () => remove(c) : undefined} />)
      )}
    </div>
  );
}
