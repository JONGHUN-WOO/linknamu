import type { LinkItem } from "@/data/profile";

export default function LinkCard({ title, url, icon }: LinkItem) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="flex w-full items-center gap-3 rounded-2xl border border-gray-200 bg-white px-5 py-4 text-gray-900 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-md active:translate-y-0"
    >
      {icon && <span className="text-xl" aria-hidden>{icon}</span>}
      <span className="flex-1 text-center font-semibold">{title}</span>
      {icon && <span className="w-5" aria-hidden />}
    </a>
  );
}
