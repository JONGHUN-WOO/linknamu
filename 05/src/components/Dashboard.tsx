"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, STATUS_LABEL } from "@/lib/client";
import { todayKST, weekEndOf, weekStartOf } from "@/lib/dates";
import { STATUSES, type GoalWithProgress, type TodoWithNames, type WeeklyPlan } from "@/lib/schemas";
import { ProgressBar } from "./ProgressBar";

type Data = {
  today: string;
  todos: TodoWithNames[];
  plans: WeeklyPlan[];
  goals: GoalWithProgress[];
};

const STATUS_COLOR = { todo: "text-gray-700", doing: "text-blue-600", done: "text-emerald-600" } as const;

function Section({
  title,
  sub,
  href,
  children,
}: {
  title: string;
  sub?: string;
  href: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-semibold">{title}</h2>
          {sub && <p className="text-sm text-gray-500">{sub}</p>}
        </div>
        <Link href={href} className="shrink-0 text-sm whitespace-nowrap text-blue-600">
          전체 보기
        </Link>
      </div>
      {children}
    </section>
  );
}

function ProgressRow({ title, progress, sub }: { title: string; progress: number; sub: string }) {
  return (
    <li>
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate">{title}</span>
        <span className="shrink-0 font-semibold tabular-nums">{progress}%</span>
      </div>
      <ProgressBar value={progress} label={`${title} 진행률`} />
      <p className="mt-1 text-sm text-gray-500">{sub}</p>
    </li>
  );
}

/** 오늘 할 일 현황, 이번 주 계획 진행률, 올해 1년 목표 진행률을 한 화면에 모아 보여준다. */
export function Dashboard() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    // 날짜는 브라우저에서 계산한다 (서버 렌더와 자정 무렵 어긋나지 않도록).
    const today = todayKST();
    Promise.all([
      api<TodoWithNames[]>(`/api/todos?date=${today}`),
      api<WeeklyPlan[]>("/api/weekly-plans"),
      api<GoalWithProgress[]>("/api/goals"),
    ])
      .then(([todos, plans, goals]) => alive && setData({ today, todos, plans, goals }))
      .catch((err) => alive && setError(err instanceof Error ? err.message : "불러오지 못했습니다."));
    return () => {
      alive = false;
    };
  }, []);

  if (error) return <p className="py-10 text-center text-red-600">{error}</p>;
  if (!data) return <p className="py-10 text-center text-gray-400">불러오는 중…</p>;

  const { today, todos, plans, goals } = data;
  const weekStart = weekStartOf(today);
  const weekPlans = plans.filter((p) => p.weekStart === weekStart);
  const year = Number(today.slice(0, 4));
  const yearGoals = goals.filter((g) => g.year === year);
  const doneCount = todos.filter((t) => t.status === "done").length;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">대시보드</h1>

      <Section title="오늘 할 일" sub={today} href="/board">
        {todos.length === 0 ? (
          <p className="text-gray-400">오늘 할 일이 없어요.</p>
        ) : (
          <>
            <ul className="grid grid-cols-3 gap-2 text-center">
              {STATUSES.map((s) => (
                <li key={s} className="rounded-xl bg-gray-50 py-3">
                  <p className={`text-2xl font-bold tabular-nums ${STATUS_COLOR[s]}`}>
                    {todos.filter((t) => t.status === s).length}
                  </p>
                  <p className="text-sm text-gray-500">{STATUS_LABEL[s]}</p>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-sm text-gray-500">
              {todos.length}개 중 {doneCount}개 완료
            </p>
          </>
        )}
      </Section>

      <Section title="이번 주 계획" sub={`${weekStart} ~ ${weekEndOf(today)}`} href="/weekly">
        {weekPlans.length === 0 ? (
          <p className="text-gray-400">이번 주 계획이 없어요.</p>
        ) : (
          <ul className="flex flex-col gap-4">
            {weekPlans.map((p) => (
              <ProgressRow key={p.id} title={p.title} progress={p.progress} sub={`할 일 ${p.total}개 중 ${p.done}개 완료`} />
            ))}
          </ul>
        )}
      </Section>

      <Section title={`${year}년 목표`} href="/goals">
        {yearGoals.length === 0 ? (
          <p className="text-gray-400">올해 1년 목표가 없어요.</p>
        ) : (
          <ul className="flex flex-col gap-4">
            {yearGoals.map((g) => (
              <ProgressRow key={g.id} title={g.title} progress={g.progress} sub={`주간 계획 ${g.planCount}개`} />
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
