import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { Search, Bell, Menu } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import Sidebar from "./Sidebar";

export default function Layout() {
  const { user } = useAuth();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => setMenuOpen(false), [location.pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="flex h-screen bg-slate-50">
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 shrink-0 bg-white border-b border-slate-100 flex items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              onClick={() => setMenuOpen(true)}
              aria-label="Buka menu"
              className="lg:hidden shrink-0 rounded-xl p-2 text-slate-500 hover:bg-slate-50"
            >
              <Menu size={20} />
            </button>
            <div className={`flex items-center gap-2 bg-slate-50 rounded-xl px-3 py-2 w-96 max-w-full ${user?.role === "PATIENT" || user?.role === "ADMIN" ? "invisible" : ""}`}>
              <Search size={16} className="text-slate-400 shrink-0" />
              <input placeholder="Cari pasien, MRN, dokter..." className="bg-transparent outline-none text-sm w-full min-w-0 placeholder:text-slate-400" />
            </div>
          </div>
          <div className="flex items-center gap-4 shrink-0">
            <button className="relative text-slate-400 hover:text-slate-600">
              <Bell size={20} />
              <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-red-500" />
            </button>
            <div className="flex items-center gap-2">
              <div className="h-9 w-9 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center font-semibold text-sm">
                {user?.name?.slice(0, 1).toUpperCase()}
              </div>
              <div className="text-sm hidden sm:block">
                <p className="font-medium text-slate-700 leading-tight">{user?.name}</p>
                <p className="text-xs text-slate-400 leading-tight">{roleLabel(user?.role)}</p>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function roleLabel(role?: string) {
  const map: Record<string, string> = { ADMIN: "Admin Sistem", STAFF: "Petugas Pendaftaran", NURSE: "Perawat", DOCTOR: "Dokter", PATIENT: "Pasien" };
  return role ? map[role] || role : "";
}