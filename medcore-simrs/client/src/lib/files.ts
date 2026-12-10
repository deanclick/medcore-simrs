import { api } from "./api";

export const MAX_FILE_MB = 10;
export const ACCEPT_FILES = "image/jpeg,image/png,image/webp,application/pdf";

/** Membaca File menjadi base64 (tanpa prefix data:...). */
export function fileToBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const s = String(r.result || "");
      resolve(s.slice(s.indexOf(",") + 1));
    };
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

/** Ambil berkas lewat permintaan ber-token, lalu buka di tab baru (pratinjau) atau unduh. */
export async function openProtectedFile(url: string, filename: string, mode: "view" | "download") {
  // Tab dibuka lebih dulu (saat klik) supaya tidak diblokir popup blocker.
  const win = mode === "view" ? window.open("", "_blank") : null;
  try {
    const res = await api.get(url, { responseType: "blob", params: mode === "view" ? { inline: 1 } : undefined });
    const href = URL.createObjectURL(res.data);
    if (win) {
      win.location.href = href;
    } else {
      const a = document.createElement("a");
      a.href = href;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
    setTimeout(() => URL.revokeObjectURL(href), 60_000);
  } catch (e) {
    win?.close();
    throw e;
  }
}

export const fmtSize = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
