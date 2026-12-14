/** 진행률 막대 (0~100). 채움 너비가 진행률에 비례한다. */
export function ProgressBar({ value, label }: { value: number; label: string }) {
  const pct = Math.min(100, Math.max(0, Math.round(value)));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      className="h-2 w-full overflow-hidden rounded-full bg-gray-100"
    >
      <div
        data-fill
        className={`h-full rounded-full transition-[width] ${pct === 100 ? "bg-emerald-500" : "bg-blue-500"}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
