export interface RxRow {
  medicationId: string;
  dose: string;
  route: string;
  frequency: string;
  durationDays: number;
  quantity: number;
  instructions: string;
  /** true = jumlah dihitung otomatis dari dosis x frekuensi x lama hari (mati begitu dokter mengetik jumlah sendiri). */
  autoQty?: boolean;
}

/** Berapa kali minum per hari dari teks frekuensi: "3x sehari" -> 3, "tiap 8 jam" -> 3. Null kalau tidak pasti (prn). */
export function timesPerDay(freq: string): number | null {
  const f = freq.toLowerCase();
  if (/prn|bila perlu|jika perlu|k\/p/.test(f)) return null;
  const x = f.match(/(\d+)\s*x/);
  if (x) return Number(x[1]);
  const h = f.match(/tiap\s*(\d+)\s*jam/);
  if (h && Number(h[1]) > 0) return Math.max(1, Math.round(24 / Number(h[1])));
  return null;
}

/** Jumlah satuan per sekali minum: "1 tablet" -> 1, "½ tablet" -> 0.5. Null untuk ml/puff (dihitung per kemasan oleh dokter). */
export function unitsPerDose(dose: string): number | null {
  const d = dose.toLowerCase().replace(",", ".");
  if (/ml|puff|tetes|oles/.test(d)) return null;
  if (d.includes("½")) return 0.5;
  if (d.includes("¼")) return 0.25;
  const m = d.match(/(\d+(?:\.\d+)?)(?:\s*\/\s*(\d+))?/);
  if (!m) return null;
  return m[2] ? Number(m[1]) / Number(m[2]) : Number(m[1]);
}

export function suggestQuantity(row: Pick<RxRow, "dose" | "frequency" | "durationDays">): number | null {
  const t = timesPerDay(row.frequency);
  const u = unitsPerDose(row.dose);
  if (!t || !u || !row.durationDays) return null;
  return Math.max(1, Math.ceil(t * u * row.durationDays));
}

/** Terapkan perubahan satu kolom; hitung ulang jumlah kalau masih mode otomatis. */
export function updateRow(row: RxRow, patch: Partial<RxRow>): RxRow {
  const next = { ...row, ...patch };
  if ("quantity" in patch) next.autoQty = false;
  else if (next.autoQty) {
    const q = suggestQuantity(next);
    if (q) next.quantity = q;
  }
  return next;
}
