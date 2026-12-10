import { FormEvent, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Search, UserPlus, UserCheck, Plus, AlertTriangle } from "lucide-react";
import { api } from "../lib/api";
import { fileToBase64 } from "../lib/files";
import { matchOption } from "../lib/ktp";
import { useOptions } from "../lib/options";
import Badge from "../components/Badge";
import KtpScanner, { KtpScanResult } from "../components/KtpScanner";
import OptionSelect from "../components/OptionSelect";
import PatientIdentityFields, { EMPTY_IDENTITY, IdentityForm } from "../components/PatientIdentityFields";
import { ContactEditor, ContactForm, ContactRow, EMPTY_CONTACT } from "../components/FamilyContacts";

type Mode = "OLD" | "NEW";
interface VisitForm { departmentId: string; practitionerId: string; visitType: string }
interface Result { patientId: string; mrn: string; patientName: string; queueLabel: string; department: string; doctor: string; warning?: string }

const errText = (e: any, fallback: string) => {
  const v = e?.response?.data?.error;
  return typeof v === "string" ? v : fallback;
};
const fmtDate = (d: string) => new Date(d).toLocaleDateString("id-ID", { dateStyle: "medium" });

export default function Registration() {
  const [mode, setMode] = useState<Mode>("OLD");
  const [result, setResult] = useState<Result | null>(null);
  const [preselect, setPreselect] = useState<string | null>(null); // NIK pasien lama yang terdeteksi di form pasien baru

  if (result) {
    return (
      <div className="max-w-2xl">
        <div className="card text-center py-10 space-y-2">
          <Badge tone="green">Pendaftaran Berhasil</Badge>
          <p className="text-lg font-semibold text-slate-800">{result.patientName}</p>
          <p className="text-slate-500">No. RM <span className="font-semibold text-slate-700">{result.mrn}</span></p>
          <p className="text-slate-500 pt-2">Nomor Antrean {result.department}</p>
          <p className="text-5xl font-bold text-brand-600">{result.queueLabel}</p>
          <p className="text-sm text-slate-500">Dokter: {result.doctor}</p>
          {result.warning && <p className="text-xs text-amber-600">{result.warning}</p>}
          <div className="flex gap-2 justify-center pt-4">
            <button onClick={() => setResult(null)} className="rounded-xl bg-brand-600 text-white px-4 py-2 text-sm font-medium">Daftarkan Pasien Lain</button>
            <Link to={`/patients/${result.patientId}`} className="rounded-xl border border-slate-200 text-slate-600 px-4 py-2 text-sm font-medium">Lihat Data Pasien</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-slate-800">Pendaftaran Rawat Jalan</h1>
        <div className="flex rounded-xl bg-white border border-slate-200 p-1">
          <button onClick={() => setMode("OLD")} className={`rounded-lg px-3 py-1.5 text-sm font-medium flex items-center gap-1.5 ${mode === "OLD" ? "bg-brand-600 text-white" : "text-slate-500"}`}><UserCheck size={15} /> Pasien Lama</button>
          <button onClick={() => setMode("NEW")} className={`rounded-lg px-3 py-1.5 text-sm font-medium flex items-center gap-1.5 ${mode === "NEW" ? "bg-brand-600 text-white" : "text-slate-500"}`}><UserPlus size={15} /> Pasien Baru</button>
        </div>
      </div>
      {mode === "OLD" ? (
        <OldPatient onDone={setResult} initialQuery={preselect} />
      ) : (
        <NewPatient onDone={setResult} onExisting={(nik) => { setPreselect(nik); setMode("OLD"); }} />
      )}
    </div>
  );
}

// ── Pasien lama ─────────────────────────────────────────────
function OldPatient({ onDone, initialQuery }: { onDone: (r: Result) => void; initialQuery: string | null }) {
  const [q, setQ] = useState(initialQuery ?? "");
  const [items, setItems] = useState<any[] | null>(null);
  const [selected, setSelected] = useState<any>(null);

  useEffect(() => {
    if (q.trim().length < 3) return setItems(null);
    const t = setTimeout(() => api.get("/registration/search", { params: { q: q.trim() } }).then((r) => {
      setItems(r.data);
      // Kalau dicari dengan NIK persis (dari form pasien baru), langsung pilih.
      if (r.data.length === 1 && r.data[0].nik === q.trim()) setSelected(r.data[0]);
    }), 300);
    return () => clearTimeout(t);
  }, [q]);

  if (selected) {
    return (
      <div className="space-y-4">
        <div className="card space-y-2">
          <div className="flex justify-between items-start">
            <div>
              <p className="font-semibold text-slate-800">{selected.name}</p>
              <p className="text-sm text-slate-500">{selected.mrn} · NIK {selected.nik || "-"} · {selected.gender === "MALE" ? "Laki-laki" : "Perempuan"} · Lahir {fmtDate(selected.dateOfBirth)}</p>
              <p className="text-sm text-slate-500">{selected.phone || "-"} · {selected.address || "-"}</p>
            </div>
            <button onClick={() => setSelected(null)} className="text-sm text-brand-600 font-medium">Ganti pasien</button>
          </div>
          <div className="grid grid-cols-2 gap-3 text-sm pt-2 border-t border-slate-100">
            <p><span className="text-slate-400">Kunjungan terakhir: </span>{selected.lastVisit ? `${fmtDate(selected.lastVisit.date)} · ${selected.lastVisit.department ?? ""} · ${selected.lastVisit.doctor}` : "Belum pernah"}</p>
            <p><span className="text-slate-400">Kontak darurat: </span>{selected.emergencyContact ? `${selected.emergencyContact.name} (${selected.emergencyContact.relationship}) ${selected.emergencyContact.phone}` : <span className="text-amber-600">belum ada</span>}</p>
            {selected.allergies && <p className="col-span-2 text-red-600"><span className="text-slate-400">Alergi: </span>{selected.allergies}</p>}
          </div>
          {selected.todayQueues.length > 0 && (
            <p className="text-sm text-amber-700 flex items-center gap-1.5"><AlertTriangle size={14} /> Sudah punya antrean hari ini: {selected.todayQueues.map((t: any) => `${t.label} (${t.department})`).join(", ")}</p>
          )}
          <p className="text-xs text-slate-400">Perlu ubah data atau kontak keluarga? Buka <Link to={`/patients/${selected.id}`} className="text-brand-600">data pasien</Link>.</p>
        </div>
        <VisitCard
          patientId={selected.id}
          insurance={{ provider: selected.insuranceProvider || "", policy: selected.insurancePolicyNumber || "" }}
          onDone={onDone}
        />
      </div>
    );
  }

  return (
    <div className="card space-y-3">
      <div className="flex items-center gap-2 bg-slate-50 rounded-xl px-3 py-2">
        <Search size={16} className="text-slate-400" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari No. RM, NIK, nama, atau no. telepon (min. 3 karakter)" className="bg-transparent outline-none text-sm w-full" />
      </div>
      {items === null ? (
        <p className="text-sm text-slate-400">Ketik untuk mencari pasien yang pernah terdaftar.</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-slate-500">Pasien tidak ditemukan. Jika belum pernah berobat, gunakan tab <b>Pasien Baru</b>.</p>
      ) : (
        <div className="divide-y divide-slate-50">
          {items.map((p) => (
            <button key={p.id} onClick={() => setSelected(p)} className="w-full text-left py-2.5 px-2 rounded-lg hover:bg-slate-50 flex justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-slate-700">{p.name} <span className="text-slate-400 font-normal">· {p.mrn}</span></p>
                <p className="text-xs text-slate-400">NIK {p.nik || "-"} · Lahir {fmtDate(p.dateOfBirth)} · {p.phone || "-"}</p>
              </div>
              {p.todayQueues.length > 0 && <Badge tone="amber">Antrean hari ini</Badge>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Pasien baru ─────────────────────────────────────────────
function NewPatient({ onDone, onExisting }: { onDone: (r: Result) => void; onExisting: (nik: string) => void }) {
  const opts = useOptions("RELIGION", "MARITAL_STATUS", "BLOOD_TYPE", "DOCUMENT_CATEGORY", "INSURANCE");
  const [identity, setIdentity] = useState<IdentityForm>(EMPTY_IDENTITY);
  const [scanned, setScanned] = useState<string[]>([]);
  const [ktpFile, setKtpFile] = useState<File | null>(null);
  const [contacts, setContacts] = useState<ContactForm[]>([]);
  const [editing, setEditing] = useState<{ idx: number; c: ContactForm } | null>(null);
  const [existing, setExisting] = useState<{ nik: string; msg: string } | null>(null);
  // Pasien yang sudah tersimpan: kalau langkah buat antrean gagal lalu petugas klik ulang, pasien tidak dibuat dua kali.
  const created = useRef<{ id: string; mrn: string } | null>(null);

  useEffect(() => {
    if (!identity.insuranceProvider && opts.INSURANCE?.length) setIdentity((f) => ({ ...f, insuranceProvider: f.insuranceProvider || opts.INSURANCE[0] }));
  }, [opts.INSURANCE]); // eslint-disable-line react-hooks/exhaustive-deps

  function applyScan(r: KtpScanResult) {
    const d = r.data;
    const next: IdentityForm = { ...identity };
    const marked: string[] = [];
    const put = (k: keyof IdentityForm, v: string | undefined) => {
      if (v) {
        next[k] = v;
        marked.push(k);
      }
    };
    put("nik", d.nik);
    put("name", d.name);
    put("birthPlace", d.birthPlace);
    put("dateOfBirth", d.dateOfBirth);
    put("gender", d.gender);
    put("bloodType", matchOption(d.bloodType, opts.BLOOD_TYPE ?? [], 0.99));
    put("religion", matchOption(d.religion, opts.RELIGION ?? []));
    put("maritalStatus", matchOption(d.maritalStatus, opts.MARITAL_STATUS ?? []));
    put("occupation", d.occupation);
    put("address", d.address);
    setIdentity(next);
    setScanned(marked);
    setKtpFile(r.file);
  }

  // Cek NIK ke server begitu 16 digit: kalau sudah terdaftar, arahkan ke Pasien Lama (tidak boleh dobel No. RM).
  useEffect(() => {
    setExisting(null);
    if (!/^\d{16}$/.test(identity.nik)) return;
    api.get("/registration/search", { params: { q: identity.nik } }).then((r) => {
      const hit = r.data.find((p: any) => p.nik === identity.nik);
      if (hit) setExisting({ nik: identity.nik, msg: `NIK ini sudah terdaftar: ${hit.name} (${hit.mrn}).` });
    }).catch(() => void 0);
  }, [identity.nik]);

  async function submitPatient(visit: VisitForm): Promise<Result> {
    if (created.current) {
      const { data: v } = await api.post("/registration/visit", { patientId: created.current.id, ...visit });
      return { patientId: created.current.id, mrn: v.mrn, patientName: v.patientName, queueLabel: v.queueLabel, department: v.department, doctor: v.doctor };
    }
    if (identity.name.trim().length < 2) throw new Error("Nama pasien wajib diisi.");
    if (!identity.dateOfBirth) throw new Error("Tanggal lahir wajib diisi.");
    if (identity.nik && !/^\d{16}$/.test(identity.nik)) throw new Error("NIK harus 16 digit (atau kosongkan).");
    if (editing) throw new Error("Simpan atau batalkan dulu kontak keluarga yang sedang diisi.");
    const { insuranceProvider, insurancePolicyNumber, ...rest } = identity;
    const body = {
      ...rest,
      insuranceProvider, insurancePolicyNumber: /umum|bayar sendiri/i.test(insuranceProvider) ? "" : insurancePolicyNumber,
      contacts: contacts.map(({ id, ...c }) => c),
    };
    let patient: any;
    try {
      ({ data: patient } = await api.post("/patients", body));
    } catch (e: any) {
      if (e.response?.status === 409 && e.response.data?.existing) {
        setExisting({ nik: identity.nik, msg: e.response.data.error });
        throw new Error(e.response.data.error);
      }
      throw e;
    }
    created.current = { id: patient.id, mrn: patient.mrn };
    // Foto KTP disimpan sebagai berkas pasien (kategori yang mengandung "KTP", atau kategori pertama).
    let warning: string | undefined;
    if (ktpFile) {
      try {
        const category = (opts.DOCUMENT_CATEGORY ?? []).find((c) => /ktp|identitas/i.test(c)) ?? opts.DOCUMENT_CATEGORY?.[0] ?? "KTP";
        await api.post(`/patients/${patient.id}/documents`, { category, title: "Scan KTP", originalName: ktpFile.name || "ktp.jpg", mimeType: ktpFile.type, dataBase64: await fileToBase64(ktpFile) });
      } catch {
        warning = "Pasien terdaftar, tetapi foto KTP gagal disimpan. Unggah ulang dari menu Berkas di data pasien.";
      }
    }
    const { data: v } = await api.post("/registration/visit", { patientId: patient.id, ...visit });
    return { patientId: patient.id, mrn: v.mrn, patientName: v.patientName, queueLabel: v.queueLabel, department: v.department, doctor: v.doctor, warning };
  }

  return (
    <div className="space-y-4">
      <div className="card space-y-4">
        <KtpScanner onResult={applyScan} />
        {existing && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-sm text-amber-800 flex justify-between items-center gap-3">
            <span>{existing.msg} Gunakan pendaftaran pasien lama agar No. RM tidak ganda.</span>
            <button onClick={() => onExisting(existing.nik)} className="rounded-lg bg-amber-600 text-white text-xs px-3 py-1.5 font-medium shrink-0">Buka sebagai Pasien Lama</button>
          </div>
        )}
        <PatientIdentityFields value={identity} onChange={(v) => setIdentity(v)} scanned={scanned} />
      </div>

      <div className="card space-y-2">
        <div className="flex justify-between items-center">
          <p className="font-medium text-slate-700 text-sm">Kontak Keluarga / Penanggung Jawab</p>
          {!editing && <button type="button" onClick={() => setEditing({ idx: -1, c: { ...EMPTY_CONTACT, isEmergency: contacts.length === 0 } })} className="text-sm text-brand-600 font-medium flex items-center gap-1"><Plus size={14} /> Tambah</button>}
        </div>
        {editing && (
          <ContactEditor
            value={editing.c}
            onCancel={() => setEditing(null)}
            onSave={(c) => {
              let list = editing.idx >= 0 ? contacts.map((x, i) => (i === editing.idx ? c : x)) : [...contacts, c];
              if (c.isEmergency) list = list.map((x) => (x === c ? x : { ...x, isEmergency: false }));
              setContacts(list);
              setEditing(null);
            }}
          />
        )}
        {contacts.length === 0 && !editing && <p className="text-sm text-amber-600">Belum ada kontak keluarga. Disarankan minimal satu kontak darurat.</p>}
        {contacts.map((c, i) => <ContactRow key={i} c={c} onEdit={() => setEditing({ idx: i, c })} onDelete={() => setContacts(contacts.filter((_, j) => j !== i))} />)}
      </div>

      <VisitCard disabled={!!existing} submitLabel="Simpan Pasien & Buat Nomor Antrean" onSubmitOverride={submitPatient} onDone={onDone} />
    </div>
  );
}

// ── Kunjungan: poli, dokter, jenis kunjungan, penjamin ──────
function VisitCard({
  patientId, insurance, onDone, onSubmitOverride, submitLabel = "Daftarkan & Buat Nomor Antrean", disabled,
}: {
  patientId?: string;
  insurance?: { provider: string; policy: string };
  onDone: (r: Result) => void;
  onSubmitOverride?: (v: VisitForm) => Promise<Result>;
  submitLabel?: string;
  disabled?: boolean;
}) {
  const opts = useOptions("VISIT_TYPE", "INSURANCE");
  const [departments, setDepartments] = useState<any[]>([]);
  const [practitioners, setPractitioners] = useState<any[]>([]);
  const [v, setV] = useState<VisitForm>({ departmentId: "", practitionerId: "", visitType: "" });
  const [ins, setIns] = useState(insurance ?? { provider: "", policy: "" });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => { api.get("/departments").then((r) => setDepartments(r.data)); }, []);
  useEffect(() => {
    if (v.departmentId) api.get("/departments/practitioners", { params: { departmentId: v.departmentId } }).then((r) => setPractitioners(r.data));
    else setPractitioners([]);
  }, [v.departmentId]);
  useEffect(() => {
    if (!v.visitType && opts.VISIT_TYPE?.length) setV((x) => ({ ...x, visitType: x.visitType || opts.VISIT_TYPE[0] }));
  }, [opts.VISIT_TYPE]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (onSubmitOverride) {
        onDone(await onSubmitOverride(v));
      } else {
        const selfPay = /umum|bayar sendiri/i.test(ins.provider);
        const { data } = await api.post("/registration/visit", { patientId, ...v, insuranceProvider: ins.provider, insurancePolicyNumber: selfPay ? "" : ins.policy });
        onDone({ patientId: patientId!, mrn: data.mrn, patientName: data.patientName, queueLabel: data.queueLabel, department: data.department, doctor: data.doctor });
      }
    } catch (err: any) {
      setError(errText(err, err?.message || "Gagal mendaftarkan kunjungan."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="card space-y-3">
      <p className="font-medium text-slate-700 text-sm">Kunjungan Hari Ini</p>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-sm font-medium text-slate-600">Poli *</label>
          <select required value={v.departmentId} onChange={(e) => setV({ ...v, departmentId: e.target.value, practitionerId: "" })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
            <option value="">Pilih poli</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </div>
        <div>
          <label className="text-sm font-medium text-slate-600">Dokter *</label>
          <select required value={v.practitionerId} onChange={(e) => setV({ ...v, practitionerId: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" disabled={!v.departmentId}>
            <option value="">Pilih dokter</option>
            {practitioners.map((p) => <option key={p.id} value={p.id}>{p.user.name}</option>)}
          </select>
        </div>
        <div><label className="text-sm font-medium text-slate-600">Jenis Kunjungan</label><OptionSelect options={opts.VISIT_TYPE} value={v.visitType} onChange={(x) => setV({ ...v, visitType: x })} allowEmpty={false} /></div>
        {insurance && (
          <div className="grid grid-cols-2 gap-2">
            <div><label className="text-sm font-medium text-slate-600">Penjamin</label><OptionSelect options={opts.INSURANCE} value={ins.provider} onChange={(x) => setIns({ ...ins, provider: x })} /></div>
            <div><label className="text-sm font-medium text-slate-600">No. Kartu</label><input value={/umum|bayar sendiri/i.test(ins.provider) ? "" : ins.policy} disabled={/umum|bayar sendiri/i.test(ins.provider)} onChange={(e) => setIns({ ...ins, policy: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></div>
          </div>
        )}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button disabled={submitting || disabled} className="w-full rounded-xl bg-brand-600 text-white py-2.5 text-sm font-medium hover:bg-brand-700 disabled:opacity-60">
        {submitting ? "Memproses..." : submitLabel}
      </button>
    </form>
  );
}
