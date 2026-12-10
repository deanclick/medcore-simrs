import { useRef, useState } from "react";
import { ScanLine, Upload } from "lucide-react";
import { KtpParseResult, parseKtpText } from "../lib/ktp";

export interface KtpScanResult extends KtpParseResult {
  rawText: string;
  file: File;
}

/**
 * Scan e-KTP dari foto (kamera HP/tablet, webcam, atau file scanner) memakai OCR di browser (tesseract.js).
 * Gambar KTP tidak dikirim ke layanan luar; OCR berjalan di komputer petugas.
 * Catatan: saat pertama dipakai, data bahasa Indonesia (~10 MB) diunduh sekali dari CDN lalu disimpan di cache browser.
 */
export default function KtpScanner({ onResult, compact }: { onResult: (r: KtpScanResult) => void; compact?: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [last, setLast] = useState<KtpScanResult | null>(null);
  const [showRaw, setShowRaw] = useState(false);

  async function handle(file: File) {
    setError(null);
    setLast(null);
    if (!file.type.startsWith("image/")) return setError("Pilih file gambar (JPG/PNG) hasil foto atau scan KTP.");
    if (file.size > 10 * 1024 * 1024) return setError("Ukuran gambar maksimal 10 MB.");
    setPreview(URL.createObjectURL(file));
    setProgress("Menyiapkan gambar...");
    try {
      const canvas = await preprocess(file);
      setProgress("Memuat mesin OCR (pertama kali agak lama)...");
      const { createWorker } = await import("tesseract.js");
      const worker = await createWorker("ind", 1, {
        logger: (m: any) => {
          if (m.status === "recognizing text") setProgress(`Membaca teks KTP... ${Math.round((m.progress || 0) * 100)}%`);
        },
      });
      await worker.setParameters({ tessedit_pageseg_mode: "6" as any, preserve_interword_spaces: "1" });
      const { data } = await worker.recognize(canvas);
      await worker.terminate();
      const parsed = parseKtpText(data.text || "");
      const result = { ...parsed, rawText: data.text || "", file };
      setLast(result);
      onResult(result);
    } catch (e: any) {
      console.error(e);
      setError("Gagal membaca KTP. Pastikan komputer terhubung internet saat pertama kali memakai fitur scan, atau isi data secara manual.");
    } finally {
      setProgress(null);
    }
  }

  return (
    <div className={`rounded-xl border border-dashed border-brand-200 bg-brand-50/40 ${compact ? "p-3" : "p-4"} space-y-2`}>
      <div className="flex items-center gap-3">
        {preview ? (
          <img src={preview} alt="Foto KTP" className="h-16 w-24 object-cover rounded-lg border border-slate-200" />
        ) : (
          <div className="h-16 w-24 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-brand-500"><ScanLine size={26} /></div>
        )}
        <div className="flex-1">
          <p className="text-sm font-medium text-slate-700">Scan KTP</p>
          <p className="text-xs text-slate-500">Foto KTP tegak lurus, terang, tidak silau, memenuhi bingkai. Data akan terisi otomatis; tetap periksa sebelum menyimpan.</p>
        </div>
        <button type="button" disabled={!!progress} onClick={() => inputRef.current?.click()} className="rounded-xl bg-brand-600 text-white text-sm px-3 py-2 font-medium flex items-center gap-1.5 disabled:opacity-60">
          <Upload size={15} /> {preview ? "Scan ulang" : "Ambil / pilih foto"}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) handle(f);
          }}
        />
      </div>
      {progress && <p className="text-xs text-brand-700">{progress}</p>}
      {error && <p className="text-xs text-red-600">{error}</p>}
      {last && (
        <div className="text-xs space-y-1">
          <p className="text-emerald-700">{last.found.length ? `Terbaca: ${last.found.length} isian. Isian yang diisi dari scan ditandai biru.` : "Tidak ada isian yang terbaca."}</p>
          {last.warnings.map((w) => <p key={w} className="text-amber-700">⚠ {w}</p>)}
          <button type="button" onClick={() => setShowRaw(!showRaw)} className="text-slate-400 underline">{showRaw ? "Sembunyikan" : "Lihat"} teks mentah OCR</button>
          {showRaw && <pre className="whitespace-pre-wrap bg-white border border-slate-100 rounded-lg p-2 text-[11px] text-slate-500 max-h-40 overflow-y-auto">{last.rawText}</pre>}
        </div>
      )}
    </div>
  );
}

/** Perbesar (OCR butuh huruf cukup besar), ubah ke abu-abu, dan regangkan kontras. */
async function preprocess(file: File): Promise<HTMLCanvasElement> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = reject;
    i.src = URL.createObjectURL(file);
  });
  const targetW = Math.min(2400, Math.max(1600, img.naturalWidth));
  const scale = targetW / img.naturalWidth;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.naturalWidth * scale);
  canvas.height = Math.round(img.naturalHeight * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const px = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = px.data;
  let min = 255;
  let max = 0;
  for (let i = 0; i < d.length; i += 4) {
    const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    d[i] = d[i + 1] = d[i + 2] = g;
    if (g < min) min = g;
    if (g > max) max = g;
  }
  const range = Math.max(1, max - min);
  for (let i = 0; i < d.length; i += 4) {
    const v = ((d[i] - min) / range) * 255;
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(px, 0, 0);
  URL.revokeObjectURL(img.src);
  return canvas;
}
