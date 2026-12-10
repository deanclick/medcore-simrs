import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Cross } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(email, password);
      navigate("/");
    } catch (err: any) {
      setError(err.response?.data?.error || "Gagal masuk. Periksa kembali email dan kata sandi Anda.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <div className="h-12 w-12 rounded-2xl bg-brand-600 text-white flex items-center justify-center mb-3">
            <Cross size={24} />
          </div>
          <h1 className="text-xl font-semibold text-slate-800">MedCore SIMRS</h1>
          <p className="text-sm text-slate-400">Integrated Hospital Information System</p>
        </div>

        <form onSubmit={onSubmit} className="card space-y-4">
          <div>
            <label className="text-sm font-medium text-slate-600">Email</label>
            <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500" />
          </div>
          <div>
            <label className="text-sm font-medium text-slate-600">Kata Sandi</label>
            <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500" />
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button disabled={loading} className="w-full rounded-xl bg-brand-600 text-white py-2.5 text-sm font-medium hover:bg-brand-700 disabled:opacity-60">
            {loading ? "Memproses..." : "Masuk"}
          </button>
          <p className="text-xs text-slate-400 text-center pt-2">
            Demo (sandi Password123!): admin@medcore.local (pendaftaran), perawat@medcore.local, dokter1@medcore.local (dr. Stephen), pasien1@medcore.local
          </p>
          <p className="text-sm text-center"><Link to="/register" className="text-brand-600 font-medium">Pasien baru? Daftar akun portal (No. RM dibuat otomatis)</Link></p>
        </form>
      </div>
    </div>
  );
}
