import ProfileHeader from "@/components/ProfileHeader";
import LinkCard from "@/components/LinkCard";
import { profile } from "@/data/profile";

export default function Home() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-emerald-50 to-white sm:flex sm:items-center sm:justify-center sm:px-4 sm:py-12">
      {/* 와이어프레임의 둥근 바깥 틀: 모바일에서는 화면 전체, 큰 화면에서는 가운데 카드 */}
      <div className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center px-6 py-12 sm:min-h-0 sm:rounded-[2.5rem] sm:border sm:border-gray-200 sm:bg-white sm:px-8 sm:py-14 sm:shadow-lg">
        <ProfileHeader name={profile.name} bio={profile.bio} imageUrl={profile.imageUrl} />

        <nav aria-label="링크 목록" className="mt-10 flex w-full flex-col gap-4">
          {profile.links.map((link) => (
            <LinkCard key={link.id} {...link} />
          ))}
        </nav>

        <footer className="mt-auto pt-12 text-sm text-gray-400">🌳 링크나무</footer>
      </div>
    </main>
  );
}
