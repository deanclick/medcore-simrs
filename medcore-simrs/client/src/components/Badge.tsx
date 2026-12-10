const TONE: Record<string, string> = {
  green: "bg-emerald-50 text-emerald-700",
  blue: "bg-brand-50 text-brand-700",
  amber: "bg-amber-50 text-amber-700",
  red: "bg-red-50 text-red-700",
  gray: "bg-slate-100 text-slate-600",
};

export default function Badge({ children, tone = "gray" }: { children: React.ReactNode; tone?: keyof typeof TONE }) {
  return <span className={`badge ${TONE[tone]}`}>{children}</span>;
}
