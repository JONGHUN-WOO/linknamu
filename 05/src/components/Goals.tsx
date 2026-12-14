"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/client";
import { todayKST } from "@/lib/dates";
import type { Goal, GoalWithProgress } from "@/lib/schemas";
import { ConfirmDialog, Modal } from "./Modal";
import { ProgressBar } from "./ProgressBar";
import { useToast } from "./Toast";

type FormValues = { title: string; year: number };

function GoalForm({
  goal,
  onSubmit,
  onClose,
}: {
  goal?: Goal;
  onSubmit: (v: FormValues) => Promise<void>;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(goal?.title ?? "");
  const [year, setYear] = useState(String(goal?.year ?? Number(todayKST().slice(0, 4))));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const y = Number(year);
    if (!title.trim()) return setError("제목을 입력하세요.");
    if (!Number.isInteger(y) || y < 2000 || y > 2100) return setError("연도는 2000~2100 사이 정수여야 합니다.");
    setSaving(true);
    setError(null);
    try {
      await onSubmit({ title: title.trim(), year: y });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "저장에 실패했습니다.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={goal ? "1년 목표 수정" : "새 1년 목표"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3" noValidate>
        <label className="field">
          <span>제목 *</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} autoFocus />
        </label>
        <label className="field">
          <span>연도 *</span>
          <input type="number" inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value)} />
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

export function Goals() {
  const [goals, setGoals] = useState<GoalWithProgress[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<GoalWithProgress | "new" | null>(null);
  const [deleting, setDeleting] = useState<GoalWithProgress | null>(null);
  const { toast, show } = useToast();

  const load = async () => setGoals(await api<GoalWithProgress[]>("/api/goals"));

  useEffect(() => {
    let alive = true;
    api<GoalWithProgress[]>("/api/goals")
      .then((g) => alive && setGoals(g))
      .catch((err) => alive && show(err instanceof Error ? err.message : "불러오지 못했습니다."))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [show]);

  async function save(values: FormValues) {
    if (editing === "new") await api("/api/goals", { method: "POST", body: values });
    else if (editing) await api(`/api/goals/${editing.id}`, { method: "PATCH", body: values });
    await load();
  }

  async function confirmDelete() {
    if (!deleting) return;
    const target = deleting;
    setDeleting(null);
    try {
      await api(`/api/goals/${target.id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      show(err instanceof Error ? err.message : "삭제에 실패했습니다.");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">1년 목표</h1>
        <button type="button" className="btn-primary" onClick={() => setEditing("new")}>
          + 추가
        </button>
      </div>

      {loading ? (
        <p className="py-10 text-center text-sm text-gray-400">불러오는 중…</p>
      ) : goals.length === 0 ? (
        <p className="py-10 text-center text-sm text-gray-400">아직 1년 목표가 없어요.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {goals.map((g) => (
            <li key={g.id} className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-blue-600">{g.year}</p>
                  <p className="break-words font-semibold">{g.title}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-2xl font-bold tabular-nums">{g.progress}%</p>
                  <p className="text-xs text-gray-500">주간 계획 {g.planCount}개</p>
                </div>
              </div>
              <div className="mt-3">
                <ProgressBar value={g.progress} label={`${g.title} 진행률`} />
              </div>
              <div className="mt-2 flex justify-end gap-1">
                <button type="button" className="btn-ghost" onClick={() => setEditing(g)}>
                  수정
                </button>
                <button type="button" className="btn-ghost text-red-600" onClick={() => setDeleting(g)}>
                  삭제
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <GoalForm goal={editing === "new" ? undefined : editing} onSubmit={save} onClose={() => setEditing(null)} />
      )}
      {deleting && (
        <ConfirmDialog
          title="1년 목표 삭제"
          message={`"${deleting.title}"을(를) 삭제할까요? 연결된 주간 계획은 지워지지 않고 연결만 해제됩니다.`}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
      {toast}
    </div>
  );
}
