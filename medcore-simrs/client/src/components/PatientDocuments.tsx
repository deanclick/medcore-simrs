import { useEffect, useRef, useState } from "react";
import { Download, Eye, FileText, Image as ImageIcon, Trash2, Upload } from "lucide-react";
import { api } from "../lib/api";
import { ACCEPT_FILES, fileToBase64, fmtSize, MAX_FILE_MB, openProtectedFile } from "../lib/files";
import { useOptions } from "../lib/options";
import { useAuth } from "../context/AuthContext";
import OptionSelect from "./OptionSelect";

const input = "mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500";

/**
 * Berkas pasien (scan KTP, kartu BPJS, rujukan luar, hasil lab luar, dsb.).
 * baseUrl: "/patients/:id/documents" (petugas/perawat/dokter) atau "/portal/documents" (pasien).
 * canDeleteAll: petugas pendaftaran boleh menghapus semua berkas; selain itu hanya berkas yang diunggah sendiri.
 */
export default function PatientDocuments({ baseUrl, canUpload, canDeleteAll }: { baseUrl: string; canUpload: boolean; canDeleteAll?: boolean }) {
  const { user } = useAuth();
  const opts = useOptions("DOCUMENT_CATEGORY");
  const fileRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<any[] | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [f, setF] = useState({ category: "", title: "", notes: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");

  const load = () => api.get(baseUrl).then((r) => setItems(r.data)).catch((e) => setError(e.response?.data?.error || "Gagal memuat berkas."));
  useEffect(() => { load(); }, [baseUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  async function upload() {
    if (!file) return;
    setError(null);
    if (!f.category) return setError("Pilih kategori berkas.");
    if (file.size > MAX_FILE_MB * 1024 * 1024) return setError(`Ukuran berkas maksimal ${MAX_FILE_MB} MB.`);
    setBusy(true);
    try {
      const dataBase64 = await fileToBase64(file);
      await api.post(baseUrl, { category: f.category, title: f.title || f.category, notes: f.notes, originalName: file.name, mimeType: file.type, dataBase64 });
      setFile(null);
      setF({ category: "", title: "", notes: "" });
      load();
    } catch (e: any) {
      setError(e.response?.data?.error || "Gagal mengunggah berkas.");
    } finally {
      setBusy(false);
    }
  }

  async function view(doc: any, mode: "view" | "download") {
    try {
      await openProtectedFile(`${baseUrl}/${doc.id}/file`, doc.originalName, mode);
    } catch (e: any) {
      setError("Gagal membuka berkas.");
    }
  }

  async function remove(doc: any) {
    if (!window.confirm(`Hapus berkas "${doc.title}"? Berkas disembunyikan dari daftar (arsip tetap tersimpan untuk audit).`)) return;
    try {
      await api.delete(`${baseUrl}/${doc.id}`);
      load();
    } catch (e: any) {
      setError(e.response?.data?.error || "Gagal menghapus berkas.");
    }
  }

  const categories = Array.from(new Set((items ?? []).map((d) => d.category)));
  const shown = (items ?? []).filter((d) => !filter || d.category === filter);

  return (
    <div className="card space-y-3">
      <div className="flex justify-between items-center gap-2">
        <p className="font-medium text-slate-700 text-sm">Berkas Pasien</p>
        {categories.length > 1 && (
          <select value={filter} onChange={(e) => setFilter(e.target.value)} className="rounded-lg border border-slate-200 text-xs px-2 py-1">
            <option value="">Semua kategori</option>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </select>
        )}
      </div>

      {canUpload && (
        <div className="rounded-xl border border-dashed border-slate-200 p-3 space-y-2">
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => fileRef.current?.click()} className="rounded-lg border border-slate-200 text-slate-600 text-xs px-3 py-1.5 flex items-center gap-1.5"><Upload size={13} /> Pilih berkas</button>
            <span className="text-xs text-slate-500 truncate">{file ? `${file.name} (${fmtSize(file.size)})` : `JPG, PNG, WEBP, atau PDF, maks ${MAX_FILE_MB} MB`}</span>
            <input ref={fileRef} type="file" accept={ACCEPT_FILES} className="hidden" onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ""; }} />
          </div>
          {file && (
            <div className="grid grid-cols-3 gap-2">
              <div><label className="text-xs font-medium text-slate-500">Kategori *</label><OptionSelect options={opts.DOCUMENT_CATEGORY} value={f.category} onChange={(v) => setF({ ...f, category: v })} placeholder="Pilih kategori" /></div>
              <div><label className="text-xs font-medium text-slate-500">Judul</label><input className={input} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="mis. Rujukan Puskesmas" /></div>
              <div><label className="text-xs font-medium text-slate-500">Catatan</label><input className={input} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div>
            </div>
          )}
          {file && (
            <div className="flex gap-2 justify-end">
              <button type="button" onClick={() => setFile(null)} className="rounded-lg border border-slate-200 text-slate-600 text-xs px-3 py-1.5">Batal</button>
              <button type="button" disabled={busy} onClick={upload} className="rounded-lg bg-brand-600 text-white text-xs px-3 py-1.5 font-medium disabled:opacity-50">{busy ? "Mengunggah..." : "Unggah"}</button>
            </div>
          )}
        </div>
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}

      {items === null ? (
        <p className="text-sm text-slate-400">Memuat...</p>
      ) : shown.length === 0 ? (
        <p className="text-sm text-slate-400">Belum ada berkas.</p>
      ) : (
        <div className="divide-y divide-slate-50">
          {shown.map((d) => {
            const canDelete = canDeleteAll || d.uploadedById === user?.id;
            return (
              <div key={d.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-9 w-9 shrink-0 rounded-lg bg-slate-50 flex items-center justify-center text-slate-400">{d.mimeType === "application/pdf" ? <FileText size={17} /> : <ImageIcon size={17} />}</div>
                  <div className="min-w-0">
                    <p className="font-medium text-slate-700 truncate">{d.title} <span className="badge bg-slate-100 text-slate-500 ml-1">{d.category}</span></p>
                    <p className="text-xs text-slate-400 truncate">
                      {new Date(d.createdAt).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })} · {fmtSize(d.sizeBytes)} · {d.uploadedByRole === "PATIENT" ? "diunggah pasien" : d.uploadedBy?.name || "-"}
                      {d.notes ? ` · ${d.notes}` : ""}
                    </p>
                  </div>
                </div>
                <div className="flex gap-1 shrink-0">
                  <button onClick={() => view(d, "view")} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600" title="Lihat"><Eye size={15} /></button>
                  <button onClick={() => view(d, "download")} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600" title="Unduh"><Download size={15} /></button>
                  {canDelete && <button onClick={() => remove(d)} className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600" title="Hapus"><Trash2 size={15} /></button>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
