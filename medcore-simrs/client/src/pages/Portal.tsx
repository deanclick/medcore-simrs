import { FormEvent, useEffect, useState } from "react";
import { api, downloadPortalLetter, downloadPortalResume, LETTER_LABEL } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { useOptions } from "../lib/options";
import OptionSelect from "../components/OptionSelect";
import FamilyContacts from "../components/FamilyContacts";
import PatientDocuments from "../components/PatientDocuments";
import { useNavigate, useParams } from "react-router-dom";
import { isPortalTab, PortalTab } from "../lib/portalMenu";


const STATUS_ID: Record<string, string> = {
  WAITING: "Menunggu",
  CALLED: "Dipanggil, silakan menuju poli",
  IN_CONSULTATION: "Sedang diperiksa",
  COMPLETED: "Selesai",
  SKIPPED: "Terlewat, hubungi petugas",
  SCHEDULED: "Terjadwal",
  CONFIRMED: "Terkonfirmasi",
  CANCELLED: "Dibatalkan",
  NO_SHOW: "Tidak hadir",
};
const fmt = (d: string) => new Date(d).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
const fmtDay = (d: string) => new Date(d).toLocaleDateString("id-ID", { dateStyle: "full" });
const input = "mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500";
const errMsg = (e: any, fallback: string) => e.response?.data?.error || fallback;

function localISO(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function Portal() {
  const { user } = useAuth();
  const params = useParams();
  const navigate = useNavigate();
  const tab: PortalTab = isPortalTab(params.tab) ? params.tab : "queue";
  const setTab = (t: PortalTab) => navigate(`/portal/${t}`);
  const [me, setMe] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const loadMe = () => api.get("/portal/me").then((r) => setMe(r.data)).catch((e) => setError(errMsg(e, "Gagal memuat data pasien.")));
  useEffect(() => { loadMe(); }, []);

  return (
    <div className="max-w-5xl space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-slate-800">Halo, {user?.name}</h1>
        {me && <p className="text-sm text-slate-400">No. RM {me.mrn}</p>}
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
      {tab === "queue" && <QueueTab goBook={() => setTab("book")} />}
      {tab === "book" && <BookTab done={() => setTab("appointments")} />}
      {tab === "appointments" && <AppointmentsTab goQueue={() => setTab("queue")} />}
      {tab === "docs" && <DocsTab mrn={me?.mrn} />}
      {tab === "files" && (
        <div className="space-y-2">
          <p className="text-sm text-slate-500">Unggah KTP, kartu BPJS/asuransi, atau surat rujukan dari faskes lain supaya petugas dan dokter bisa melihatnya. Berkas dari rumah sakit tidak bisa dihapus dari portal.</p>
          <PatientDocuments baseUrl="/portal/documents" canUpload />
        </div>
      )}
      {tab === "labs" && <LabsTab />}
      {tab === "profile" && me && <ProfileTab me={me} onSaved={loadMe} />}
    </div>
  );
}

function QueueTab({ goBook }: { goBook: () => void }) {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    const load = () => api.get("/portal/queue").then((r) => { setData(r.data); setErr(null); }).catch(() => setErr("Gagal memperbarui antrean."));
    load();
    const t = setInterval(load, 10000); // perbarui otomatis tiap 10 detik
    return () => clearInterval(t);
  }, []);
  if (!data) return <p className="text-sm text-slate-400">Memuat...</p>;
  if (data.entries.length === 0)
    return (
      <div className="card text-sm text-slate-500 space-y-2">
        <p>Anda belum memiliki nomor antrean hari ini.</p>
        <button onClick={goBook} className="rounded-xl bg-brand-600 text-white px-4 py-2 text-sm font-medium">Daftar Kunjungan Online</button>
      </div>
    );
  return (
    <div className="space-y-3">
      {data.entries.map((q: any) => (
        <div key={q.id} className="card space-y-3">
          <div className="flex justify-between text-sm">
            <span className="font-medium text-slate-700">{q.department}</span>
            <span className="text-slate-400">{q.doctor}</span>
          </div>
          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="rounded-2xl bg-brand-50 py-4">
              <p className="text-xs text-slate-500">Nomor Anda</p>
              <p className="text-3xl font-bold text-brand-700">{q.myLabel}</p>
            </div>
            <div className="rounded-2xl bg-slate-50 py-4">
              <p className="text-xs text-slate-500">Sedang dilayani di poli ini</p>
              <p className="text-3xl font-bold text-slate-700">{q.servingLabel ?? "-"}</p>
            </div>
          </div>
          <p className="text-sm text-slate-600">
            {q.status === "WAITING" ? `Status: Menunggu. Pasien di depan Anda: ${q.patientsAhead}.` : `Status: ${STATUS_ID[q.status] || q.status}.`}
          </p>
          {q.status === "WAITING" && (
            <p className="text-xs text-slate-400">{q.vitalsDone ? "Tanda vital Anda sudah diukur perawat. Tunggu dipanggil." : "Silakan menuju poli untuk pengukuran tanda vital oleh perawat."}</p>
          )}
        </div>
      ))}
      <p className="text-xs text-slate-400">{err ?? `Diperbarui otomatis tiap 10 detik. Terakhir: ${new Date(data.updatedAt).toLocaleTimeString("id-ID")}. Nomor antrean dibuat per poli. Jika nomor Anda terlewat, hubungi petugas.`}</p>
    </div>
  );
}

/** Daftar kunjungan sendiri dari rumah: pilih poli, dokter, dan tanggal. */
function BookTab({ done }: { done: () => void }) {
  const [opts, setOpts] = useState<any>(null);
  const [deptId, setDeptId] = useState("");
  const [docId, setDocId] = useState("");
  const [date, setDate] = useState(localISO(new Date()));
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);

  useEffect(() => { api.get("/portal/booking/options").then((r) => setOpts(r.data)); }, []);
  if (!opts) return <p className="text-sm text-slate-400">Memuat...</p>;

  const dept = opts.departments.find((d: any) => d.id === deptId);
  const max = new Date();
  max.setDate(max.getDate() + opts.maxDaysAhead);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { data } = await api.post("/portal/appointments", { practitionerId: docId, date });
      setResult(data);
    } catch (err: any) {
      setError(errMsg(err, "Pendaftaran gagal."));
    } finally {
      setLoading(false);
    }
  }

  if (result)
    return (
      <div className="card text-center space-y-2 py-8">
        <p className="text-emerald-600 font-semibold">Pendaftaran berhasil</p>
        <p className="text-sm text-slate-600">{result.department} · {result.doctor}</p>
        <p className="text-sm text-slate-400">{fmtDay(result.scheduledAt)}</p>
        {result.queue ? (
          <>
            <p className="text-xs text-slate-500 pt-2">Nomor antrean Anda</p>
            <p className="text-5xl font-bold text-brand-600">{result.queue.queueLabel}</p>
            <p className="text-xs text-slate-400">Datang ke poli, perawat akan mengukur tanda vital sebelum Anda dipanggil.</p>
          </>
        ) : (
          <p className="text-xs text-slate-400 pt-2">Nomor antrean diambil pada hari kunjungan lewat menu Janji Temu (tombol “Ambil Nomor Antrean”).</p>
        )}
        <button onClick={done} className="mt-3 rounded-xl bg-brand-600 text-white px-4 py-2 text-sm font-medium">Lihat Janji Temu</button>
      </div>
    );

  return (
    <form onSubmit={submit} className="card space-y-3">
      <p className="text-sm text-slate-500">Daftar kunjungan rawat jalan tanpa antre di loket. Untuk hari ini, Anda langsung mendapat nomor antrean poli.</p>
      <div>
        <label className="text-sm font-medium text-slate-600">Poli</label>
        <select required className={input} value={deptId} onChange={(e) => { setDeptId(e.target.value); setDocId(""); }}>
          <option value="">Pilih poli</option>
          {opts.departments.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </div>
      <div>
        <label className="text-sm font-medium text-slate-600">Dokter</label>
        <select required className={input} value={docId} onChange={(e) => setDocId(e.target.value)} disabled={!dept}>
          <option value="">Pilih dokter</option>
          {dept?.doctors.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </div>
      <div>
        <label className="text-sm font-medium text-slate-600">Tanggal kunjungan</label>
        <input required type="date" className={input} value={date} min={localISO(new Date())} max={localISO(max)} onChange={(e) => setDate(e.target.value)} />
        <p className="text-xs text-slate-400 mt-1">Bisa sampai {opts.maxDaysAhead} hari ke depan.</p>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button disabled={loading} className="w-full rounded-xl bg-brand-600 text-white py-2.5 text-sm font-medium hover:bg-brand-700 disabled:opacity-60">{loading ? "Memproses..." : "Daftar Sekarang"}</button>
    </form>
  );
}

function AppointmentsTab({ goQueue }: { goQueue: () => void }) {
  const [data, setData] = useState<any>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const load = () => api.get("/portal/appointments").then((r) => setData(r.data));
  useEffect(() => { load(); }, []);

  async function run(fn: () => Promise<any>, ok?: (r: any) => string) {
    setMsg(null);
    try {
      const r = await fn();
      if (ok) setMsg(ok(r.data));
    } catch (e: any) {
      setMsg(errMsg(e, "Aksi gagal."));
    }
    load();
  }

  if (!data) return <p className="text-sm text-slate-400">Memuat...</p>;
  const list = (items: any[], empty: string, actions: boolean) =>
    items.length === 0 ? <p className="text-sm text-slate-400">{empty}</p> : items.map((a) => (
      <div key={a.id} className="card text-sm space-y-2">
        <div className="flex justify-between gap-3">
          <div>
            <p className="font-medium text-slate-700">{a.department} · {a.doctor}</p>
            <p className="text-slate-400">{fmtDay(a.scheduledAt)} · {a.type}</p>
            {a.queueLabel && <p className="text-brand-600 font-semibold">Nomor antrean {a.queueLabel}</p>}
          </div>
          <span className="text-slate-500 text-right">{STATUS_ID[a.status] || a.status}</span>
        </div>
        {actions && (a.canCheckin || a.canCancel) && (
          <div className="flex gap-2">
            {a.canCheckin && <button onClick={() => run(() => api.post(`/portal/appointments/${a.id}/checkin`), (d) => `Nomor antrean Anda: ${d.queueLabel}`)} className="rounded-lg bg-brand-600 text-white text-xs px-3 py-1.5 font-medium">Ambil Nomor Antrean</button>}
            {a.canCancel && <button onClick={() => window.confirm("Batalkan janji temu ini?") && run(() => api.post(`/portal/appointments/${a.id}/cancel`), () => "Janji temu dibatalkan.")} className="rounded-lg border border-red-200 text-red-600 text-xs px-3 py-1.5 font-medium">Batalkan</button>}
          </div>
        )}
      </div>
    ));
  return (
    <div className="space-y-3">
      {msg && <div className="card text-sm text-slate-700 flex justify-between"><span>{msg}</span><button onClick={goQueue} className="text-brand-600 font-medium text-xs">Lihat antrean</button></div>}
      <h2 className="text-sm font-semibold text-slate-600">Akan datang</h2>
      {list(data.upcoming, "Tidak ada janji temu mendatang.", true)}
      <h2 className="text-sm font-semibold text-slate-600 pt-2">Riwayat terakhir</h2>
      {list(data.past, "Belum ada riwayat.", false)}
    </div>
  );
}

function DocsTab({ mrn }: { mrn?: string }) {
  const [rows, setRows] = useState<any[] | null>(null);
  useEffect(() => { api.get("/portal/resumes").then((r) => setRows(r.data)); }, []);
  if (!rows) return <p className="text-sm text-slate-400">Memuat...</p>;
  if (rows.length === 0) return <div className="card text-sm text-slate-500">Belum ada kunjungan yang selesai.</div>;
  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <div key={r.id} className="card space-y-1 text-sm">
          <div className="flex justify-between">
            <p className="font-medium text-slate-700">{fmt(r.date)} · {r.doctor}</p>
            <button onClick={() => downloadPortalResume(r.id, mrn)} className="text-xs text-brand-600 font-medium">Unduh Resume (PDF)</button>
          </div>
          {r.department && <p className="text-slate-400">{r.department}</p>}
          <p className="text-slate-600"><span className="text-slate-400">Diagnosis: </span>{r.diagnoses.join("; ") || "-"}</p>
          <p className="text-slate-600"><span className="text-slate-400">Obat: </span>{r.medications.join(", ") || "-"}</p>
          {r.letters.length > 0 && (
            <div className="pt-2 mt-1 border-t border-slate-100 space-y-1">
              {r.letters.map((l: any) => (
                <div key={l.id} className="flex justify-between text-xs">
                  <span className="text-slate-600">
                    {LETTER_LABEL[l.type]}
                    {l.type === "CONTROL" && l.controlDate ? ` · kontrol ${new Date(l.controlDate).toLocaleDateString("id-ID", { dateStyle: "medium" })}` : ""}
                    {l.type === "SICK" && l.sickDays ? ` · ${l.sickDays} hari` : ""}
                    {l.type === "REFERRAL" && l.destinationFacility ? ` · ${l.destinationFacility}` : ""}
                  </span>
                  <button onClick={() => downloadPortalLetter(l.id, l.letterNumber)} className="text-brand-600 font-medium">Unduh PDF</button>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function LabsTab() {
  const [rows, setRows] = useState<any[] | null>(null);
  useEffect(() => { api.get("/portal/labs").then((r) => setRows(r.data)); }, []);
  if (!rows) return <p className="text-sm text-slate-400">Memuat...</p>;
  if (rows.length === 0) return <div className="card text-sm text-slate-500">Belum ada pemeriksaan laboratorium.</div>;
  return (
    <div className="space-y-3">
      {rows.map((o) => (
        <div key={o.id} className="card text-sm">
          <div className="flex justify-between mb-2">
            <p className="font-medium text-slate-700">{fmt(o.date)} · {o.doctor}</p>
            <span className="text-xs text-slate-400">{o.released ? "Hasil tersedia" : "Hasil belum tersedia"}</span>
          </div>
          <table className="w-full">
            <thead><tr className="text-left text-xs text-slate-400"><th>Tes</th><th>Nilai rujukan</th><th>Hasil</th></tr></thead>
            <tbody>
              {o.items.map((it: any) => (
                <tr key={it.id} className="border-t border-slate-50">
                  <td className="py-1.5">{it.test}</td>
                  <td className="text-slate-500">{it.referenceRange} {it.unit}</td>
                  <td>{it.value != null ? <span>{it.value} {it.flag && it.flag !== "N" && <span className="badge bg-red-50 text-red-700">{it.flag === "H" ? "Tinggi" : "Rendah"}</span>}</span> : <span className="text-slate-400">Sedang diproses</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      <p className="text-xs text-slate-400">Hasil ditampilkan setelah diverifikasi petugas laboratorium. Konsultasikan arti hasil dengan dokter Anda.</p>
    </div>
  );
}

function ProfileTab({ me, onSaved }: { me: any; onSaved: () => void }) {
  const opts = useOptions("INSURANCE", "BLOOD_TYPE");
  const [f, setF] = useState({
    phone: me.phone || "", address: me.address || "", bloodType: me.bloodType || "", allergies: me.allergies || "",
    insuranceProvider: me.insuranceProvider || "", insurancePolicyNumber: me.insurancePolicyNumber || "",
  });
  useEffect(() => {
    if (!f.insuranceProvider && opts.INSURANCE?.length) setF((x) => ({ ...x, insuranceProvider: x.insuranceProvider || opts.INSURANCE[0] }));
  }, [opts.INSURANCE]); // eslint-disable-line react-hooks/exhaustive-deps
  const selfPay = /umum|bayar sendiri/i.test(f.insuranceProvider);
  const [msg, setMsg] = useState<string | null>(null);
  const [pw, setPw] = useState({ currentPassword: "", newPassword: "" });
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  async function save(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    try { await api.put("/portal/me", f); setMsg("Profil diperbarui."); onSaved(); } catch (err: any) { setMsg(errMsg(err, "Gagal menyimpan.")); }
  }
  async function changePw(e: FormEvent) {
    e.preventDefault();
    setPwMsg(null);
    try { await api.post("/portal/change-password", pw); setPwMsg("Kata sandi diganti."); setPw({ currentPassword: "", newPassword: "" }); } catch (err: any) { setPwMsg(errMsg(err, "Gagal mengganti kata sandi.")); }
  }

  const ro = (label: string, value: string) => (
    <div><p className="text-xs text-slate-400">{label}</p><p className="text-sm text-slate-700">{value || "—"}</p></div>
  );
  return (
    <div className="space-y-4">
      <div className="card grid grid-cols-2 gap-3">
        {ro("Nama", me.name)}
        {ro("No. Rekam Medis", me.mrn)}
        {ro("NIK", me.nikMasked)}
        {ro("Tanggal Lahir", new Date(me.dateOfBirth).toLocaleDateString("id-ID", { dateStyle: "long" }))}
        {ro("Email", me.email)}
        {ro("Tempat Lahir", me.birthPlace)}
        {ro("Agama", me.religion)}
        <p className="col-span-2 text-xs text-slate-400">Nama, NIK, dan tanggal lahir hanya bisa diubah petugas pendaftaran.</p>
      </div>
      <form onSubmit={save} className="card space-y-3">
        <p className="font-medium text-slate-700 text-sm">Data kontak dan kesehatan</p>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="text-xs font-medium text-slate-500">Telepon</label><input className={input} value={f.phone} onChange={set("phone")} required /></div>
          <div><label className="text-xs font-medium text-slate-500">Alamat</label><input className={input} value={f.address} onChange={set("address")} required /></div>
          <div><label className="text-xs font-medium text-slate-500">Golongan darah</label><OptionSelect options={opts.BLOOD_TYPE} value={f.bloodType} onChange={(v) => setF({ ...f, bloodType: v })} placeholder="Tidak tahu" /></div>
          <div><label className="text-xs font-medium text-slate-500">Alergi</label><input className={input} value={f.allergies} onChange={set("allergies")} /></div>
          <div><label className="text-xs font-medium text-slate-500">Penjamin</label><OptionSelect options={opts.INSURANCE} value={f.insuranceProvider} onChange={(v) => setF({ ...f, insuranceProvider: v })} allowEmpty={false} /></div>
          <div><label className="text-xs font-medium text-slate-500">No. kartu</label><input className={input} value={selfPay ? "" : f.insurancePolicyNumber} disabled={selfPay} onChange={set("insurancePolicyNumber")} /></div>
        </div>
        {msg && <p className="text-sm text-slate-600">{msg}</p>}
        <button className="rounded-xl bg-brand-600 text-white text-sm px-4 py-2 font-medium">Simpan</button>
      </form>
      <FamilyContacts baseUrl="/portal/contacts" canEdit title="Kontak Keluarga (dihubungi bila darurat)" />
      <form onSubmit={changePw} className="card space-y-3">
        <p className="font-medium text-slate-700 text-sm">Ganti kata sandi</p>
        <div className="grid grid-cols-2 gap-3">
          <input type="password" placeholder="Kata sandi saat ini" className={input} value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required />
          <input type="password" placeholder="Kata sandi baru (min. 8)" minLength={8} className={input} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required />
        </div>
        {pwMsg && <p className="text-sm text-slate-600">{pwMsg}</p>}
        <button className="rounded-xl border border-brand-200 text-brand-600 text-sm px-4 py-2 font-medium">Ganti Kata Sandi</button>
      </form>
    </div>
  );
}
