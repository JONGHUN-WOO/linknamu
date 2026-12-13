import Image from "next/image";

type Props = {
  name: string;
  bio: string;
  imageUrl?: string;
};

export default function ProfileHeader({ name, bio, imageUrl }: Props) {
  return (
    <header className="flex flex-col items-center text-center">
      {/* 흰 테두리 + 부드러운 그림자로 살짝 떠 있는 느낌 */}
      <div className="rounded-full bg-white/70 p-1.5 shadow-[0_12px_32px_-12px_rgba(120,72,40,0.35)] ring-1 ring-white/80">
        <div className="relative h-28 w-28 overflow-hidden rounded-full bg-orange-100 sm:h-32 sm:w-32">
          {imageUrl ? (
            <Image src={imageUrl} alt={`${name} 프로필 사진`} fill sizes="128px" className="object-cover" priority />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-4xl font-semibold text-orange-700">
              {name.charAt(0)}
            </span>
          )}
        </div>
      </div>
      <h1 className="mt-6 text-2xl font-bold tracking-tight text-stone-900">{name}</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-stone-500">{bio}</p>
    </header>
  );
}
