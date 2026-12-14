import { Suspense } from "react";
import { Board } from "@/components/Board";

// Board는 ?date= 쿼리를 읽으므로 Suspense 안에서 렌더한다 (Cache Components 요구사항).
export default function BoardPage() {
  return (
    <Suspense fallback={<p className="py-10 text-center text-sm text-gray-400">불러오는 중…</p>}>
      <Board />
    </Suspense>
  );
}
