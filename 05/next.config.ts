import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // GitHub 아바타 (UserMenu)
  images: { remotePatterns: [{ protocol: "https", hostname: "avatars.githubusercontent.com" }] },
  // "/"는 대시보드로 보낸다. 페이지 안에서 redirect()를 부르면 개발 서버가 `instant` 검증 오류를 띄운다.
  async redirects() {
    return [{ source: "/", destination: "/dashboard", permanent: false }];
  },
  turbopack: {
    // 05/는 상위 링크나무 폴더(별도 package-lock.json) 안에 있으므로 루트를 이 폴더로 고정한다.
    root: path.join(__dirname),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
