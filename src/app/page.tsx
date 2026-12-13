import ProfileHeader from "@/components/ProfileHeader";
import LinkCard from "@/components/LinkCard";
import { profile } from "@/data/profile";

export default function Home() {
  return (
    <main className="relative isolate min-h-screen overflow-hidden">
      {/* 배경 장식: 흐릿한 빛 번짐 (글래스 카드 뒤로 은은하게 비침) */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -top-24 -left-20 h-72 w-72 rounded-full bg-orange-200/50 blur-3xl" />
        <div className="absolute top-1/3 -right-24 h-80 w-80 rounded-full bg-rose-200/40 blur-3xl" />
        <div className="absolute -bottom-24 left-1/4 h-72 w-72 rounded-full bg-amber-100/60 blur-3xl" />
      </div>

      <div className="mx-auto flex min-h-screen w-full max-w-[26rem] flex-col items-center px-7 pt-20 pb-10 sm:pt-28">
        <ProfileHeader name={profile.name} bio={profile.bio} imageUrl={profile.imageUrl} />

        <nav aria-label="링크 목록" className="mt-12 flex w-full flex-col gap-4">
          {profile.links.map((link) => (
            <LinkCard key={link.id} {...link} />
          ))}
        </nav>

        <footer className="mt-auto pt-16 text-xs tracking-wide text-stone-400">🌳 링크나무</footer>
      </div>
    </main>
  );
}
