import axios from "axios";

export const api = axios.create({ baseURL: "/api" });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("medcore_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem("medcore_token");
      localStorage.removeItem("medcore_user");
      window.location.href = "/login";
    }
    return Promise.reject(err);
  }
);

/** Mengunduh PDF lewat permintaan ber-token (tautan <a href> biasa tidak membawa header auth). */
export async function downloadPdf(url: string, filename: string) {
  const res = await api.get(url, { responseType: "blob" });
  const href = window.URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(href);
}

export const downloadResume = (encounterId: string, mrn?: string) => downloadPdf(`/encounters/${encounterId}/resume`, `Resume-${mrn || encounterId.slice(0, 8)}.pdf`);
/** Pasien mengunduh resume miliknya sendiri lewat portal. */
export const downloadPortalResume = (encounterId: string, mrn?: string) => downloadPdf(`/portal/resumes/${encounterId}/pdf`, `Resume-${mrn || encounterId.slice(0, 8)}.pdf`);
/** Cetak surat kontrol / rujukan / surat sakit (dokter). */
export const downloadLetter = (letterId: string, number?: string) => downloadPdf(`/letters/${letterId}/pdf`, `${(number || letterId.slice(0, 8)).replace(/\//g, "-")}.pdf`);
/** Pasien mengunduh surat miliknya lewat portal. */
export const downloadPortalLetter = (letterId: string, number?: string) => downloadPdf(`/portal/letters/${letterId}/pdf`, `${(number || letterId.slice(0, 8)).replace(/\//g, "-")}.pdf`);

export const LETTER_LABEL: Record<string, string> = { CONTROL: "Surat Kontrol", REFERRAL: "Surat Rujukan", SICK: "Surat Keterangan Sakit" };

/** Label nomor antrean per poli, mis. GEN-007. */
export const queueLabel = (q: { queueLabel?: string; queueNumber: number; department?: { code?: string } }) =>
  q.queueLabel || `${q.department?.code || "ANT"}-${String(q.queueNumber).padStart(3, "0")}`;
