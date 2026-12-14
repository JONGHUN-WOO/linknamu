import { Suspense } from "react";
import { LoginScreen } from "@/components/LoginScreen";

export const metadata = { title: "로그인 · 할 일 관리" };

// ?error= 쿼리를 읽으므로 Suspense 안에서 렌더한다 (Cache Components 요구사항).
export default function LoginPage() {
  return (
    <Suspense>
      <LoginScreen />
    </Suspense>
  );
}
