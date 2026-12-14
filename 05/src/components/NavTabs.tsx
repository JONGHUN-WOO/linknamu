"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/dashboard", label: "대시보드" },
  { href: "/board", label: "보드" },
  { href: "/todos", label: "목록" },
  { href: "/weekly", label: "주간 계획" },
  { href: "/goals", label: "1년 목표" },
] as const;

/** 하단 탭 (모바일 우선) */
export function NavTabs() {
  const pathname = usePathname();
  if (pathname === "/login") return null;
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-gray-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul className="mx-auto flex max-w-5xl">
        {TABS.map((t) => {
          const active = pathname.startsWith(t.href);
          return (
            <li key={t.href} className="flex-1">
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={`block py-3 text-center text-sm font-medium ${active ? "text-blue-600" : "text-gray-500"}`}
              >
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
