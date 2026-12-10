import { FormEvent, useEffect, useState } from "react";
import { KeyRound, Pencil, Plus, Search } from "lucide-react";
import { api } from "../../lib/api";
import { useAuth } from "../../context/AuthContext";
import Badge from "../../components/Badge";

const ROLE_LABEL: Record<string, string> = { ADMIN: "Admin Sistem", STAFF: "Petugas Pendaftaran", NURSE: "Perawat", DOCTOR: "Dokter" };
const input = "mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500";

interface Draft { id?: string; name: string; email: string; role: string; password: string; departmentId: string; specialty: string; licenseNumber: string }

/** Dokter & pengguna: tambah dokter baru (langsung punya akun login), pindah poli, nonaktifkan, reset sandi. */
export default function UsersAdmin() {
  const { user: me } = useAuth();
  const [rows, setRows] = useState<any[] | null>(null);
  const [departments, setDepartments] = useState<any[]>([]);
  const [role, setRole] = useState("DOCTOR");
  const [q, setQ] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = () => api.get("/admin/users", { params: { role, q: q || undefined } }).then((r) => setRows(r.data));
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [role, q]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { api.get("/admin/departments").then((r) => setDepartments(r.data)); }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!draft) return;
    setSaving(true);
    setError(null);
    try {
      const common = { name: draft.name, email: draft.email, departmentId: draft.departmentId, specialty: draft.specialty, licenseNumber: draft.licenseNumber };
      if (draft.id) await api.put(`/admin/users/${draft.id}`, common);
      else await api.post("/admin/users", { ...common, role: draft.role, password: draft.password });
      setDraft(null);
      load();
    } catch (err: any) {
      setError(err.response?.data?.error || "Gagal menyimpan.");
    } finally {
      setSaving(false);
    }
  }

  async function toggle(u: any) {
    if (!window.confirm(u.isActive ? `Nonaktifkan ${u.name}? Akun tidak bisa login dan (untuk dokter) tidak muncul di pilihan pendaftaran. Riwayat tetap utuh.` : `Aktifkan kembali ${u.name}?`)) return;
    try {
      await api.put(`/admin/users/${u.id}`, { isActive: !u.isActive });
      load();
    } catch (err: any) {
      window.alert(err.response?.data?.error || "Gagal mengubah status.");
    }
  }

  async function resetPassword(u: any) {
    const pw = window.prompt(`Kata sandi baru untuk ${u.name} (min. 8 karakter):`);
    if (!pw) return;
    try {
      await api.post(`/admin/users/${u.id}/reset-password`, { password: pw });
      window.alert("Kata sandi diganti. Sampaikan ke pengguna secara langsung.");
    } catch (err: any) {
      window.alert(err.response?.data?.error || "Gagal mengganti kata sandi.");
    }
  }

  const isDoctor = (draft?.role ?? role) === "DOCTOR";

  return (
    <div className="max-w-5xl space-y-4">
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-lg font-semibold text-slate-800">Dokter & Pengguna</h1>
          <p className="text-sm text-slate-400">Akun staf rumah sakit. Akun pasien dibuat sendiri oleh pasien di portal.</p>
        </div>
        {!draft && (
          <button onClick={() => { setError(null); setDraft({ name: "", email: "", role, password: "", departmentId: "", specialty: "", licenseNumber: "" }); }} className="rounded-xl bg-brand-600 text-white text-sm px-4 py-2 font-medium flex items-center gap-1.5">
            <Plus size={15} /> Tambah {ROLE_LABEL[role]}
          </button>
        )}
      </div>

      {draft && (
        <form onSubmit={save} className="card space-y-3">
          <p className="font-medium text-slate-700 text-sm">{draft.id ? `Ubah ${ROLE_LABEL[draft.role]}` : `${ROLE_LABEL[draft.role]} baru`}</p>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium text-slate-500">Nama lengkap + gelar *</label><input required className={input} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder={isDoctor ? "dr. Nama, Sp.PD" : ""} /></div>
            <div><label className="text-xs font-medium text-slate-500">Email login *</label><input required type="email" className={input} value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} /></div>
            {!draft.id && (
              <>
                <div>
                  <label className="text-xs font-medium text-slate-500">Peran</label>
                  <select className={input} value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value })}>
                    {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
                <div><label className="text-xs font-medium text-slate-500">Kata sandi awal * (min. 8)</label><input required minLength={8} type="text" className={input} value={draft.password} onChange={(e) => setDraft({ ...draft, password: e.target.value })} /></div>
              </>
            )}
            {isDoctor && (
              <>
                <div>
                  <label className="text-xs font-medium text-slate-500">Poli *</label>
                  <select required className={input} value={draft.departmentId} onChange={(e) => setDraft({ ...draft, departmentId: e.target.value })}>
                    <option value="">Pilih poli</option>
                    {departments.map((d) => <option key={d.id} value={d.id}>{d.name}{d.isActive ? "" : " (nonaktif)"}</option>)}
                  </select>
                </div>
                <div><label className="text-xs font-medium text-slate-500">Spesialisasi</label><input className={input} value={draft.specialty} onChange={(e) => setDraft({ ...draft, specialty: e.target.value })} placeholder="Penyakit Dalam" /></div>
                <div><label className="text-xs font-medium text-slate-500">No. STR / SIP</label><input className={input} value={draft.licenseNumber} onChange={(e) => setDraft({ ...draft, licenseNumber: e.target.value })} /></div>
              </>
            )}
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button disabled={saving} className="rounded-xl bg-brand-600 text-white text-sm px-4 py-2 font-medium disabled:opacity-60">{saving ? "Menyimpan..." : "Simpan"}</button>
            <button type="button" onClick={() => setDraft(null)} className="rounded-xl border border-slate-200 text-slate-600 text-sm px-4 py-2">Batal</button>
          </div>
        </form>
      )}

      <div className="card">
        <div className="flex items-center gap-3 mb-3">
          <div className="flex rounded-xl bg-slate-50 p-1">
            {Object.entries(ROLE_LABEL).map(([k, v]) => (
              <button key={k} onClick={() => setRole(k)} className={`rounded-lg px-3 py-1.5 text-xs font-medium ${role === k ? "bg-white shadow-sm text-brand-700" : "text-slate-500"}`}>{v}</button>
            ))}
          </div>
          <div className="flex items-center gap-2 bg-slate-50 rounded-xl px-3 py-2 flex-1">
            <Search size={16} className="text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama atau email" className="bg-transparent outline-none text-sm w-full" />
          </div>
        </div>
        {rows === null ? (
          <p className="text-sm text-slate-400">Memuat...</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-400 border-b border-slate-100">
                <th className="py-2 font-medium">Nama</th><th className="font-medium">Email</th>
                {role === "DOCTOR" && <><th className="font-medium">Poli</th><th className="font-medium">Spesialisasi</th></>}
                <th className="font-medium">Status</th><th />
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => (
                <tr key={u.id} className={`border-b border-slate-50 ${u.isActive ? "" : "text-slate-400"}`}>
                  <td className="py-2">{u.name}</td>
                  <td>{u.email}</td>
                  {role === "DOCTOR" && <><td>{u.department ?? <span className="text-red-500">-</span>}</td><td>{u.specialty ?? "-"}</td></>}
                  <td>{u.isActive ? <Badge tone="green">Aktif</Badge> : <Badge tone="gray">Nonaktif</Badge>}</td>
                  <td className="text-right whitespace-nowrap">
                    <button onClick={() => { setError(null); setDraft({ id: u.id, name: u.name, email: u.email, role: u.role, password: "", departmentId: u.departmentId ?? "", specialty: u.specialty ?? "", licenseNumber: u.licenseNumber ?? "" }); }} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100" title="Ubah"><Pencil size={14} /></button>
                    <button onClick={() => resetPassword(u)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100" title="Reset kata sandi"><KeyRound size={14} /></button>
                    {u.id !== me?.id && <button onClick={() => toggle(u)} className={`text-xs font-medium ml-1 ${u.isActive ? "text-red-500" : "text-emerald-600"}`}>{u.isActive ? "Nonaktifkan" : "Aktifkan"}</button>}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={6} className="py-4 text-center text-slate-400">Tidak ada data.</td></tr>}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
