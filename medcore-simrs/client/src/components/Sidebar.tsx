import { useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Users,
  ClipboardList,
  CalendarDays,
  ListOrdered,
  FileText,
  FlaskConical,
  LogOut,
  Cross,
  Ticket,
  Package,
  UserCog,
  Building2,
  Pill,
  TestTube,
  BookOpen,
  SlidersHorizontal,
  X,
  ChevronDown,
} from "lucide-react";
import { canSee, useAuth } from "../context/AuthContext";
import { PORTAL_MENU } from "../lib/portalMenu";

const NAV = [
  { key: "portal", to: "/portal", label: "Portal Pasien", icon: Ticket },
  { key: "registration", to: "/registration", label: "Pendaftaran", icon: ClipboardList },
  { key: "patients", to: "/patients", label: "Pasien", icon: Users },
  { key: "appointments", to: "/appointments", label: "Janji Temu", icon: CalendarDays },
  { key: "queue", to: "/queue", label: "Antrean", icon: ListOrdered },
  { key: "emr", to: "/emr", label: "Rekam Medis", icon: FileText },
  { key: "lab", to: "/lab", label: "Hasil Lab", icon: FlaskConical },
  { key: "rx-templates", to: "/rx-templates", label: "Paket Resep", icon: Package },
  // Data master (ADMIN)
  { key: "admin-users", to: "/admin/users", label: "Dokter & Pengguna", icon: UserCog },
  { key: "admin-departments", to: "/admin/departments", label: "Poli", icon: Building2 },
  { key: "admin-medications", to: "/admin/medications", label: "Obat", icon: Pill },
  { key: "admin-lab-tests", to: "/admin/lab-tests", label: "Tes Lab", icon: TestTube },
  { key: "admin-icd10", to: "/admin/icd10", label: "ICD-10", icon: BookOpen },
  { key: "admin-options", to: "/admin/options", label: "Opsi Pilihan", icon: SlidersHorizontal },
];

interface SidebarProps {
  /** Hanya berlaku di layar < lg: apakah drawer sedang terbuka. */
  open: boolean;
  onClose: () => void;
}

export default function Sidebar({ open, onClose }: SidebarProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const inPortal = pathname === "/portal" || pathname.startsWith("/portal/");
  const [portalOpen, setPortalOpen] = useState(inPortal);

  // Otomatis terbuka saat masuk ke halaman portal (mis. setelah login).
  useEffect(() => {
    if (inPortal) setPortalOpen(true);
  }, [inPortal]);

  return (
    <>
      {/* Overlay (layar kecil) */}
      <div
        onClick={onClose}
        aria-hidden="true"
        className={`fixed inset-0 z-30 bg-slate-900/40 transition-opacity lg:hidden ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}
      />

      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[240px] shrink-0 bg-white border-r border-slate-100 flex flex-col transition-transform duration-200 lg:static lg:z-auto lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center gap-2 px-5 py-5">
          <div className="h-9 w-9 rounded-xl bg-brand-600 text-white flex items-center justify-center shrink-0">
            <Cross size={18} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-slate-800 leading-tight">MedCore SIMRS</p>
            <p className="text-[11px] text-slate-400 leading-tight">Integrated Hospital Information System</p>
          </div>
          <button onClick={onClose} aria-label="Tutup menu" className="lg:hidden text-slate-400 hover:text-slate-600">
            <X size={20} />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-1">
          {NAV.filter((item) => canSee(user?.role, item.key)).map((item) =>
            item.key === "portal" ? (
              <div key={item.key}>
                <button
                  onClick={() => {
                    if (!inPortal) navigate("/portal/queue");
                    setPortalOpen((o) => (inPortal ? !o : true));
                  }}
                  aria-expanded={portalOpen}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                    inPortal ? "bg-brand-50 text-brand-700" : "text-slate-500 hover:bg-slate-50 hover:text-slate-700"
                  }`}
                >
                  <item.icon size={18} />
                  <span className="flex-1 text-left">{item.label}</span>
                  <ChevronDown size={16} className={`transition-transform ${portalOpen ? "rotate-180" : ""}`} />
                </button>
                {portalOpen && (
                  <div className="mt-1 ml-5 pl-3 border-l border-slate-100 space-y-1">
                    {PORTAL_MENU.map((sub) => (
                      <NavLink
                        key={sub.key}
                        to={`/portal/${sub.key}`}
                        onClick={onClose}
                        className={({ isActive }) => {
                          const active = isActive || (sub.key === "queue" && pathname === "/portal");
                          return `flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium transition-colors ${
                            active ? "bg-brand-600 text-white shadow-sm" : "text-slate-500 hover:bg-slate-50 hover:text-slate-700"
                          }`;
                        }}
                      >
                        <sub.icon size={16} />
                        {sub.label}
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                onClick={onClose}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive ? "bg-brand-600 text-white shadow-sm" : "text-slate-500 hover:bg-slate-50 hover:text-slate-700"
                  }`
                }
              >
                <item.icon size={18} />
                {user?.role === "DOCTOR" && item.key === "patients" ? "Pasien Saya" : user?.role === "ADMIN" && item.key === "rx-templates" ? "Paket Resep Bersama" : item.label}
              </NavLink>
            )
          )}
        </nav>

        <div className="p-3 border-t border-slate-100">
          <button
            onClick={() => {
              logout();
              navigate("/login");
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-500 hover:bg-red-50 hover:text-red-600"
          >
            <LogOut size={18} /> Keluar
          </button>
        </div>
      </aside>
    </>
  );
}