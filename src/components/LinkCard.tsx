import type { LinkItem } from "@/data/profile";

export default function LinkCard({ title, url, icon }: LinkItem) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex w-full items-center gap-3 rounded-3xl border border-white/70 bg-white/45 px-6 py-4 text-stone-800 shadow-[0_4px_20px_-8px_rgba(120,72,40,0.18)] backdrop-blur-md transition duration-300 ease-out hover:-translate-y-px hover:bg-white/65 hover:shadow-[0_8px_28px_-10px_rgba(120,72,40,0.25)] focus-visible:ring-2 focus-visible:ring-orange-300 focus-visible:outline-none motion-reduce:transition-none motion-reduce:hover:translate-y-0"
    >
      {icon && (
        <span className="text-lg opacity-80 transition-opacity group-hover:opacity-100" aria-hidden>
          {icon}
        </span>
      )}
      <span className="flex-1 text-center text-[15px] font-medium tracking-tight">{title}</span>
      {icon && <span className="w-5" aria-hidden />}
    </a>
  );
}
