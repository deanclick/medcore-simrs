import { Trash2 } from "lucide-react";
import { useOptions } from "../lib/options";
import { RxRow, updateRow } from "../lib/rx";
import { ComboInput } from "./OptionSelect";

const cell = "w-full rounded-lg border border-slate-200 text-xs px-2 py-1.5";

/** Baris-baris obat (dipakai di resep RME dan di editor paket resep). Pilihan dosis/rute/frekuensi/aturan pakai dari data master. */
export default function RxRowsEditor({ rows, setRows, medications }: { rows: RxRow[]; setRows: (r: RxRow[]) => void; medications: any[] }) {
  const opts = useOptions("RX_DOSE", "RX_ROUTE", "RX_FREQUENCY", "RX_INSTRUCTION");
  const set = (i: number, patch: Partial<RxRow>) => setRows(rows.map((r, j) => (j === i ? updateRow(r, patch) : r)));
  const dupIds = rows.map((r) => r.medicationId).filter((id, i, a) => id && a.indexOf(id) !== i);
  return (
    <>
      <div className="grid grid-cols-12 gap-1.5 text-[11px] text-slate-400 px-0.5">
        <span className="col-span-3">Obat</span><span className="col-span-2">Dosis</span><span>Rute</span><span className="col-span-2">Frekuensi</span><span className="col-span-2">Aturan pakai</span><span>Hari / Jml</span><span />
      </div>
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-12 gap-1.5 items-center">
          <select value={r.medicationId} onChange={(e) => set(i, { medicationId: e.target.value })} className={`col-span-3 ${cell} ${dupIds.includes(r.medicationId) ? "border-amber-400" : ""}`}>
            <option value="">Pilih obat</option>
            {medications.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <div className="col-span-2"><ComboInput id={`dose-${i}`} options={opts.RX_DOSE} value={r.dose} onChange={(v) => set(i, { dose: v })} className={cell} /></div>
          <div><ComboInput id={`route-${i}`} options={opts.RX_ROUTE} value={r.route} onChange={(v) => set(i, { route: v })} className={cell} /></div>
          <div className="col-span-2"><ComboInput id={`freq-${i}`} options={opts.RX_FREQUENCY} value={r.frequency} onChange={(v) => set(i, { frequency: v })} className={cell} /></div>
          <div className="col-span-2"><ComboInput id={`ins-${i}`} options={opts.RX_INSTRUCTION} value={r.instructions} onChange={(v) => set(i, { instructions: v })} className={cell} /></div>
          <div className="flex gap-1">
            <input type="number" min={1} title="Lama (hari)" value={r.durationDays} onChange={(e) => set(i, { durationDays: Number(e.target.value) })} className={cell} />
            <input type="number" min={1} title={r.autoQty ? "Jumlah (dihitung otomatis)" : "Jumlah"} value={r.quantity} onChange={(e) => set(i, { quantity: Number(e.target.value) })} className={`${cell} ${r.autoQty ? "bg-slate-50" : ""}`} />
          </div>
          <button onClick={() => setRows(rows.filter((_, j) => j !== i))} className="justify-self-center p-1 rounded text-slate-400 hover:text-red-600" title="Hapus baris"><Trash2 size={14} /></button>
        </div>
      ))}
      {dupIds.length > 0 && <p className="text-xs text-amber-600">⚠ Ada obat yang sama lebih dari satu kali.</p>}
      <p className="text-[11px] text-slate-400">Jumlah dihitung otomatis dari dosis × frekuensi × hari (kolom abu-abu) sampai Anda mengubahnya sendiri.</p>
    </>
  );
}
