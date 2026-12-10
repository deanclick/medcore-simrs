import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Cross } from "lucide-react";
import { api } from "../lib/api";
import { useOptions } from "../lib/options";
import { matchOption, nikConsistency } from "../lib/ktp";
import OptionSelect from "../components/OptionSelect";
import KtpScanner, { KtpScanResult } from "../components/KtpScanner";

const input = "mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500";

/** Pasien daftar sendiri dari portal. No. Rekam Medis dibuat otomatis oleh sistem. */
export default function RegisterPatient() {
  const [f, setF] = useState({
    name: "", nik: "", gender: "MALE", dateOfBirth: "", birthPlace: "", religion: "", maritalStatus: "", occupation: "",
    phone: "", address: "", bloodType: "", allergies: "", insuranceProvider: "", insurancePolicyNumber: "", email: "", password: "",
  });
  const opts = useOptions("INSURANCE", "BLOOD_TYPE", "RELIGION", "MARITAL_STATUS");
  useEffect(() => {
    if (!f.insuranceProvider && opts.INSURANCE?.length) setF((x) => ({ ...x, insuranceProvider: x.insuranceProvider || opts.INSURANCE[0] }));
  }, [opts.INSURANCE]); // eslint-disable-line react-hooks/exhaustive-deps
  const nikWarn = nikConsistency(f.nik, f.dateOfBirth, f.gender);

  /** Isi otomatis dari foto KTP. Foto tidak dikirim ke server di halaman ini (belum login); hanya teksnya yang dipakai. */
  function applyScan(r: KtpScanResult) {
    const d = r.data;
    setF((x) => ({
      ...x,
      nik: d.nik || x.nik, name: d.name || x.name, birthPlace: d.birthPlace || x.birthPlace, dateOfBirth: d.dateOfBirth || x.dateOfBirth,
      gender: d.gender || x.gender, address: d.address || x.address, occupation: d.occupation || x.occupation,
      bloodType: matchOption(d.bloodType, opts.BLOOD_TYPE ?? [], 0.99) || x.bloodType,
      religion: matchOption(d.religion, opts.RELIGION ?? []) || x.religion,
      maritalStatus: matchOption(d.maritalStatus, opts.MARITAL_STATUS ?? []) || x.maritalStatus,
    }));
  }
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState<{ mrn: string; name: string } | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { data } = await api.post("/auth/register-patient", f);
      setDone({ mrn: data.mrn, name: data.name });
    } catch (err: any) {
      setError(err.response?.data?.error || "Pendaftaran akun gagal.");
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
        <div className="card w-full max-w-sm text-center space-y-3 py-8">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-brand-600 text-white flex items-center justify-center"><Cross size={24} /></div>
          <h1 className="text-lg font-semibold text-slate-800">Akun berhasil dibuat</h1>
          <p className="text-sm text-slate-500">Halo, {done.name}. Nomor rekam medis Anda dibuat otomatis:</p>
          <p className="text-2xl font-bold text-brand-600">{done.mrn}</p>
          <p className="text-xs text-slate-400">Anda tidak perlu menghafal nomor ini. Cukup masuk dengan email dan kata sandi.</p>
          <Link to="/login" className="block rounded-xl bg-brand-600 text-white py-2.5 text-sm font-medium hover:bg-brand-700">Masuk ke Portal</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-8">
      <div className="w-full max-w-lg">
        <div className="flex flex-col items-center mb-6">
          <div className="h-12 w-12 rounded-2xl bg-brand-600 text-white flex items-center justify-center mb-3"><Cross size={24} /></div>
          <h1 className="text-xl font-semibold text-slate-800">Daftar Akun Pasien</h1>
          <p className="text-sm text-slate-400 text-center">Daftar dari rumah, tanpa perlu datang ke rumah sakit. Nomor rekam medis dibuat otomatis.</p>
        </div>
        <form onSubmit={onSubmit} className="card space-y-3">
          <KtpScanner compact onResult={applyScan} />
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2"><label className="text-sm font-medium text-slate-600">Nama Lengkap (sesuai KTP)</label><input className={input} value={f.name} onChange={set("name")} required /></div>
            <div><label className="text-sm font-medium text-slate-600">NIK (16 digit)</label><input className={input} value={f.nik} onChange={(e) => setF({ ...f, nik: e.target.value.replace(/\D/g, "").slice(0, 16) })} required inputMode="numeric" maxLength={16} pattern="\d{16}" title="16 digit angka" />{nikWarn && <p className="text-xs text-amber-600 mt-1">⚠ {nikWarn}</p>}</div>
            <div><label className="text-sm font-medium text-slate-600">Tanggal Lahir</label><input className={input} type="date" value={f.dateOfBirth} onChange={set("dateOfBirth")} required /></div>
            <div>
              <label className="text-sm font-medium text-slate-600">Jenis Kelamin</label>
              <select className={input} value={f.gender} onChange={set("gender")}><option value="MALE">Laki-laki</option><option value="FEMALE">Perempuan</option></select>
            </div>
            <div><label className="text-sm font-medium text-slate-600">Tempat Lahir</label><input className={input} value={f.birthPlace} onChange={set("birthPlace")} /></div>
            <div><label className="text-sm font-medium text-slate-600">Agama</label><OptionSelect className={input} options={opts.RELIGION} value={f.religion} onChange={(v) => setF({ ...f, religion: v })} /></div>
            <div><label className="text-sm font-medium text-slate-600">Status Perkawinan</label><OptionSelect className={input} options={opts.MARITAL_STATUS} value={f.maritalStatus} onChange={(v) => setF({ ...f, maritalStatus: v })} /></div>
            <div><label className="text-sm font-medium text-slate-600">Pekerjaan</label><input className={input} value={f.occupation} onChange={set("occupation")} /></div>
            <div><label className="text-sm font-medium text-slate-600">No. Telepon / WhatsApp</label><input className={input} value={f.phone} onChange={set("phone")} required inputMode="tel" /></div>
            <div className="col-span-2"><label className="text-sm font-medium text-slate-600">Alamat</label><input className={input} value={f.address} onChange={set("address")} required /></div>
            <div>
              <label className="text-sm font-medium text-slate-600">Golongan Darah (opsional)</label>
              <OptionSelect className={input} options={opts.BLOOD_TYPE} value={f.bloodType} onChange={(v) => setF({ ...f, bloodType: v })} placeholder="Tidak tahu" />
            </div>
            <div><label className="text-sm font-medium text-slate-600">Alergi (opsional)</label><input className={input} value={f.allergies} onChange={set("allergies")} placeholder="mis. Penisilin" /></div>
            <div>
              <label className="text-sm font-medium text-slate-600">Penjamin</label>
              <OptionSelect className={input} options={opts.INSURANCE} value={f.insuranceProvider} onChange={(v) => setF({ ...f, insuranceProvider: v })} allowEmpty={false} />
            </div>
            <div><label className="text-sm font-medium text-slate-600">No. Kartu (opsional)</label><input className={input} value={f.insurancePolicyNumber} onChange={set("insurancePolicyNumber")} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100">
            <div><label className="text-sm font-medium text-slate-600">Email</label><input className={input} type="email" value={f.email} onChange={set("email")} required /></div>
            <div><label className="text-sm font-medium text-slate-600">Kata Sandi (min. 8 karakter)</label><input className={input} type="password" minLength={8} value={f.password} onChange={set("password")} required /></div>
          </div>
          <p className="text-xs text-slate-400">Jika Anda pernah berobat dan didaftarkan di loket dengan NIK yang sama, akun ini otomatis ditautkan ke rekam medis lama Anda (tanggal lahir harus sama).</p>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button disabled={loading} className="w-full rounded-xl bg-brand-600 text-white py-2.5 text-sm font-medium hover:bg-brand-700 disabled:opacity-60">{loading ? "Memproses..." : "Buat Akun"}</button>
          <p className="text-sm text-center"><Link to="/login" className="text-brand-600 font-medium">Sudah punya akun? Masuk</Link></p>
        </form>
      </div>
    </div>
  );
}
