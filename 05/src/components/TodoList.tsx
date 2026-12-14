"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, STATUS_LABEL } from "@/lib/client";
import { STATUSES, type TodoWithNames, type WeeklyPlan } from "@/lib/schemas";
import { TodoCardView } from "./TodoCard";
import { useToast } from "./Toast";

const FILTER_KEYS = ["date", "weeklyPlanId", "status"] as const;
type FilterKey = (typeof FILTER_KEYS)[number];

/** 할 일 목록: 날짜·주간 계획·상태 필터. 필터는 URL 쿼리에 있어서 새로고침·공유해도 유지된다. */
export function TodoList() {
  const router = useRouter();
  const params = useSearchParams();
  const filters = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) ?? ""])) as Record<FilterKey, string>;
  const query = new URLSearchParams(FILTER_KEYS.flatMap((k) => (filters[k] ? [[k, filters[k]]] : []))).toString();
  const hasFilter = query !== "";

  const [todos, setTodos] = useState<TodoWithNames[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [plans, setPlans] = useState<WeeklyPlan[]>([]);
  const { toast, show } = useToast();

  useEffect(() => {
    let alive = true;
    api<WeeklyPlan[]>("/api/weekly-plans")
      .then((p) => alive && setPlans(p))
      .catch((err) => alive && show(err instanceof Error ? err.message : "주간 계획을 불러오지 못했습니다."));
    return () => {
      alive = false;
    };
  }, [show]);

  useEffect(() => {
    // 필터를 빠르게 바꿨을 때 이전 조건의 응답이 덮어쓰지 않도록 한다.
    let alive = true;
    api<TodoWithNames[]>(`/api/todos${query ? `?${query}` : ""}`)
      .then((t) => {
        if (!alive) return;
        setError(null);
        setTodos(t);
      })
      .catch((err) => {
        if (!alive) return;
        // 잘못된 필터 URL 등: 로딩 문구에 머물지 않고 오류와 초기화 버튼을 보여 준다.
        const msg = err instanceof Error ? err.message : "불러오지 못했습니다.";
        setError(msg);
        show(msg);
      });
    return () => {
      alive = false;
    };
  }, [query, show]);

  function setFilter(key: FilterKey, value: string) {
    const next = new URLSearchParams(query);
    if (value) next.set(key, value);
    else next.delete(key);
    const qs = next.toString();
    router.replace(qs ? `/todos?${qs}` : "/todos");
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">할 일 목록</h1>

      <div className="grid grid-cols-1 gap-3 rounded-2xl bg-white p-4 shadow-sm sm:grid-cols-3">
        <label className="field">
          <span>날짜</span>
          <input type="date" value={filters.date} onChange={(e) => setFilter("date", e.target.value)} />
        </label>
        <label className="field">
          <span>주간 계획</span>
          <select value={filters.weeklyPlanId} onChange={(e) => setFilter("weeklyPlanId", e.target.value)}>
            <option value="">전체</option>
            <option value="none">연결 없음</option>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} ({p.weekStart} ~ {p.weekEnd})
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>상태</span>
          <select value={filters.status} onChange={(e) => setFilter("status", e.target.value)}>
            <option value="">전체</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
        {hasFilter && (
          <button type="button" className="btn-secondary sm:col-span-3" onClick={() => router.replace("/todos")}>
            필터 초기화
          </button>
        )}
      </div>

      {error ? (
        <p role="status" className="py-10 text-center text-sm text-red-600">
          {error}
        </p>
      ) : todos === null ? (
        <p className="py-10 text-center text-sm text-gray-400">불러오는 중…</p>
      ) : todos.length === 0 ? (
        <p className="py-10 text-center text-sm text-gray-400">
          {hasFilter ? "조건에 맞는 할 일이 없어요." : "아직 할 일이 없어요."}
        </p>
      ) : (
        <ul className="flex flex-col gap-2" aria-label="할 일 목록">
          {todos.map((t) => (
            <li key={t.id} className="list-none">
              <p className="mb-1 flex gap-2 px-1 text-xs text-gray-500">
                <span>{t.date}</span>
                <span>·</span>
                <span>{STATUS_LABEL[t.status]}</span>
              </p>
              <TodoCardView todo={t} />
            </li>
          ))}
        </ul>
      )}
      {toast}
    </div>
  );
}
