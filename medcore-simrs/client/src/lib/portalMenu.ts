import { ListOrdered, ClipboardPlus, CalendarDays, FileText, FolderOpen, FlaskConical, UserCircle } from "lucide-react";

export type PortalTab = "queue" | "book" | "appointments" | "docs" | "files" | "labs" | "profile";

/** Sumber tunggal untuk submenu Portal Pasien (dipakai Sidebar & Portal). */
export const PORTAL_MENU: { key: PortalTab; label: string; icon: typeof ListOrdered }[] = [
  { key: "queue", label: "Antrean Hari Ini", icon: ListOrdered },
  { key: "book", label: "Daftar Online", icon: ClipboardPlus },
  { key: "appointments", label: "Janji Temu", icon: CalendarDays },
  { key: "docs", label: "Resume & Surat", icon: FileText },
  { key: "files", label: "Berkas Saya", icon: FolderOpen },
  { key: "labs", label: "Hasil Lab", icon: FlaskConical },
  { key: "profile", label: "Profil", icon: UserCircle },
];

export const isPortalTab = (v?: string): v is PortalTab => PORTAL_MENU.some((m) => m.key === v);