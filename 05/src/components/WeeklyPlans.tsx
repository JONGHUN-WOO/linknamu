"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { api } from "@/lib/client";
import { todayKST, weekEndOf, weekStartOf } from "@/lib/dates";
import type { Goal, WeeklyPlan } from "@/lib/schemas";
import { ConfirmDialog, Modal } from "./Modal";
import { ProgressBar } from "./ProgressBar";
import { useToast } from "./Toast";

type FormValues = { title: string; weekStart: string; goalId: string | null };

function WeeklyPlanForm({
  plan,
  goals,
  onSubmit,
  onClose,
}: {
  plan?: WeeklyPlan;
  goals: Goal[];
  onSubmit: (v: FormValues) => Promise<void>;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(plan?.title ?? "");
  const [day, setDay] = useState(plan?.weekStart ?? todayKST());
  const [goalId, setGoalId] = useState(plan?.goalId ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return setError("제목을 입력하세요.");
    if (!day) return setError("주를 선택하세요.");
    setSaving(true);
    setError(null);
    try {
      await onSubmit({ title: title.trim(), weekStart: day, goalId: goalId || null });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "저장에 실패했습니다.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={plan ? "주간 계획 수정" : "새 주간 계획"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3" noValidate>
        <label className="field">
          <span>제목 *</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} autoFocus />
        </label>
        <label className="field">
          <span>주 (아무 날짜나 고르면 그 주 월~일로 맞춰져요) *</span>
          <input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
          {day && (
            <span className="text-xs text-gray-500">
              {weekStartOf(day)} (월) ~ {weekEndOf(day)} (일)
            </span>
          )}
        </label>
        <label className="field">
          <span>1년 목표</span>
          <select value={goalId} onChange={(e) => setGoalId(e.target.value)}>
            <option value="">연결 안 함</option>
            {goals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.year} · {g.title}
              </option>
            ))}
          </select>
        </label>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="mt-2 flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            취소
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? "저장 중…" : "저장"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function WeeklyPlans() {
  const [plans, setPlans] = useState<WeeklyPlan[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<WeeklyPlan | "new" | null>(null);
  const [deleting, setDeleting] = useState<WeeklyPlan | null>(null);
  const { toast, show } = useToast();

  // 진행률은 서버가 조회 시점에 계산하므로, 화면에 들어올 때마다 새로 받는다.
  const fetchData = () => Promise.all([api<WeeklyPlan[]>("/api/weekly-plans"), api<Goal[]>("/api/goals")]);
  const apply = ([p, g]: [WeeklyPlan[], Goal[]]) => {
    setPlans(p);
    setGoals(g);
  };
  const load = async () => apply(await fetchData());

  useEffect(() => {
    let alive = true;
    fetchData()
      .then((d) => alive && apply(d))
      .catch((err) => alive && show(err instanceof Error ? err.message : "불러오지 못했습니다."))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [show]);

  const goalName = useMemo(() => new Map(goals.map((g) => [g.id, `${g.year} · ${g.title}`])), [goals]);

  async function save(values: FormValues) {
    if (editing === "new") await api("/api/weekly-plans", { method: "POST", body: values });
    else if (editing) await api(`/api/weekly-plans/${editing.id}`, { method: "PATCH", body: values });
    await load();
  }

  async function confirmDelete() {
    if (!deleting) return;
    const target = deleting;
    setDeleting(null);
    try {
      await api(`/api/weekly-plans/${target.id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      show(err instanceof Error ? err.message : "삭제에 실패했습니다.");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">주간 계획</h1>
        <button type="button" className="btn-primary" onClick={() => setEditing("new")}>
          + 추가
        </button>
      </div>

      {loading ? (
        <p className="py-10 text-center text-sm text-gray-400">불러오는 중…</p>
      ) : plans.length === 0 ? (
        <p className="py-10 text-center text-sm text-gray-400">아직 주간 계획이 없어요.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {plans.map((p) => (
            <li key={p.id} className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-words font-semibold">{p.title}</p>
                  <p className="text-xs text-gray-500">
                    {p.weekStart} ~ {p.weekEnd}
                  </p>
                  {p.goalId && <p className="mt-1 text-xs text-blue-600">🎯 {goalName.get(p.goalId)}</p>}
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-2xl font-bold tabular-nums">{p.progress}%</p>
                  <p className="text-xs text-gray-500">
                    완료 {p.done} / {p.total}
                  </p>
                </div>
              </div>
              <div className="mt-3">
                <ProgressBar value={p.progress} label={`${p.title} 진행률`} />
              </div>
              <div className="mt-2 flex justify-end gap-1">
                <button type="button" className="btn-ghost" onClick={() => setEditing(p)}>
                  수정
                </button>
                <button type="button" className="btn-ghost text-red-600" onClick={() => setDeleting(p)}>
                  삭제
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <WeeklyPlanForm
          plan={editing === "new" ? undefined : editing}
          goals={goals}
          onSubmit={save}
          onClose={() => setEditing(null)}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title="주간 계획 삭제"
          message={`"${deleting.title}"을(를) 삭제할까요? 연결된 할 일 ${deleting.total}개는 지워지지 않고 연결만 해제됩니다.`}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
      {toast}
    </div>
  );
}
