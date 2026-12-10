import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../context/AuthContext";

export default function Patients() {
  const { user } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    api.get("/patients", { params: { search, page } }).then((r) => {
      setItems(r.data.items);
      setTotal(r.data.total);
    });
  }, [search, page]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-slate-800">{user?.role === "DOCTOR" ? "Pasien Saya" : "Data Pasien"}</h1>
          {user?.role === "DOCTOR" && <p className="text-sm text-slate-400">Hanya pasien yang didaftarkan ke Anda atau pernah Anda periksa.</p>}
        </div>
        {user?.role === "STAFF" && (
          <Link to="/registration" className="rounded-xl bg-brand-600 text-white text-sm px-4 py-2 font-medium hover:bg-brand-700">
            + Pendaftaran Pasien Baru
          </Link>
        )}
      </div>

      <div className="card">
        <div className="flex items-center gap-2 bg-slate-50 rounded-xl px-3 py-2 mb-4 w-80">
          <Search size={16} className="text-slate-400" />
          <input
            placeholder="Cari nama, MRN, atau NIK..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="bg-transparent outline-none text-sm w-full"
          />
        </div>

        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-slate-400 border-b border-slate-100">
              <th className="py-2 font-medium">MRN</th>
              <th className="font-medium">Nama</th>
              <th className="font-medium">Jenis Kelamin</th>
              <th className="font-medium">Tanggal Lahir</th>
              <th className="font-medium">Telepon</th>
              <th className="font-medium">Asuransi</th>
            </tr>
          </thead>
          <tbody>
            {items.map((p) => (
              <tr key={p.id} className="border-b border-slate-50 hover:bg-slate-50">
                <td className="py-2.5">
                  <Link to={`/patients/${p.id}`} className="text-brand-600 font-medium">
                    {p.mrn}
                  </Link>
                </td>
                <td>{p.name}</td>
                <td>{p.gender === "MALE" ? "Laki-laki" : "Perempuan"}</td>
                <td>{new Date(p.dateOfBirth).toLocaleDateString("id-ID")}</td>
                <td>{p.phone}</td>
                <td>{p.insurance?.[0]?.provider || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="flex items-center justify-between pt-4 text-sm text-slate-500">
          <span>{total} pasien ditemukan</span>
          <div className="flex gap-2">
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-3 py-1 rounded-lg border border-slate-200 disabled:opacity-40">
              Sebelumnya
            </button>
            <button disabled={page * 20 >= total} onClick={() => setPage((p) => p + 1)} className="px-3 py-1 rounded-lg border border-slate-200 disabled:opacity-40">
              Berikutnya
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
