import { withCurrent } from "../lib/options";

/** Dropdown yang isinya diambil dari data master (useOptions). Nilai lama yang sudah dinonaktifkan tetap tampil. */
export default function OptionSelect({
  options, value, onChange, placeholder = "Pilih", allowEmpty = true, required, className, highlight,
}: {
  options: string[] | undefined;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  allowEmpty?: boolean;
  required?: boolean;
  className?: string;
  highlight?: boolean;
}) {
  const list = withCurrent(options, value);
  return (
    <select
      required={required}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`${className ?? "mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500"} ${highlight ? "bg-brand-50 border-brand-300" : ""}`}
    >
      {allowEmpty && <option value="">{placeholder}</option>}
      {list.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );
}

/** Input bebas + saran dari data master (datalist). Dipakai untuk resep: dokter boleh mengetik di luar daftar. */
export function ComboInput({ id, options, value, onChange, placeholder, className }: { id: string; options: string[] | undefined; value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  return (
    <>
      <input list={id} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={className} />
      <datalist id={id}>{(options ?? []).map((o) => <option key={o} value={o} />)}</datalist>
    </>
  );
}
