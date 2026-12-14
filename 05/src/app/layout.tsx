import type { Metadata, Viewport } from "next";
import { NavTabs } from "@/components/NavTabs";
import { UserMenu } from "@/components/UserMenu";
import "./globals.css";

export const metadata: Metadata = {
  title: "할 일 관리",
  description: "하루 할 일, 주간 계획, 1년 목표를 한 곳에서",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="min-h-full bg-gray-50 text-gray-900">
        <header className="mx-auto flex w-full max-w-5xl justify-end px-4 pt-3">
          <UserMenu />
        </header>
        <main className="mx-auto w-full max-w-5xl px-4 pt-2 pb-24">{children}</main>
        <NavTabs />
      </body>
    </html>
  );
}
