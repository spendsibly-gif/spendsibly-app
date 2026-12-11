import { cn } from "@/lib/utils";

// Spendsibly leaf mark + wordmark.
export default function Logo({ size = "md", className }) {
  const s = { sm: { icon: 22, text: "text-base" }, md: { icon: 28, text: "text-[19px]" }, lg: { icon: 34, text: "text-2xl" } }[size] || { icon: 28, text: "text-[19px]" };
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <svg width={s.icon} height={s.icon} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14" fill="#7BD88F" />
        <path d="M5 19 13 11" stroke="#0F1512" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <span className={cn("font-extrabold tracking-tight text-slate-900", s.text)}>Spendsibly</span>
    </span>
  );
}
