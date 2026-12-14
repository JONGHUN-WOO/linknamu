import { Suspense } from "react";
import { TodoList } from "@/components/TodoList";

// TodoList는 필터 쿼리(?date=&weeklyPlanId=&status=)를 읽으므로 Suspense 안에서 렌더한다.
export default function TodosPage() {
  return (
    <Suspense fallback={<p className="py-10 text-center text-sm text-gray-400">불러오는 중…</p>}>
      <TodoList />
    </Suspense>
  );
}
