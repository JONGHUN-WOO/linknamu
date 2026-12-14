"use client";

import { useState, type FormEvent } from "react";
import { STATUS_LABEL } from "@/lib/client";
import { STATUSES, type Status, type Todo, type WeeklyPlan } from "@/lib/schemas";
import { Modal } from "./Modal";

export type TodoFormValues = { title: string; date: string; weeklyPlanId: string | null; status?: Status };

/** 할 일 생성/수정 폼. todo가 있으면 수정 모드(상태 선택 표시). */
export function TodoForm({
  todo,
  defaultDate,
  plans,
  onSubmit,
  onClose,
}: {
  todo?: Todo;
  defaultDate: string;
  plans: WeeklyPlan[];
  onSubmit: (values: TodoFormValues) => Promise<void>;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(todo?.title ?? "");
  const [date, setDate] = useState(todo?.date ?? defaultDate);
  const [weeklyPlanId, setWeeklyPlanId] = useState(todo?.weeklyPlanId ?? "");
  const [status, setStatus] = useState<Status>(todo?.status ?? "todo");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return setError("제목을 입력하세요.");
    if (!date) return setError("날짜를 선택하세요.");
    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        title: title.trim(),
        date,
        weeklyPlanId: weeklyPlanId || null,
        ...(todo ? { status } : {}),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "저장에 실패했습니다.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={todo ? "할 일 수정" : "새 할 일"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3" noValidate>
        <label className="field">
          <span>제목 *</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} autoFocus />
        </label>
        <label className="field">
          <span>날짜 *</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="field">
          <span>주간 계획</span>
          <select value={weeklyPlanId} onChange={(e) => setWeeklyPlanId(e.target.value)}>
            <option value="">연결 안 함</option>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} ({p.weekStart} ~ {p.weekEnd})
              </option>
            ))}
          </select>
        </label>
        {todo && (
          <label className="field">
            <span>상태</span>
            <select value={status} onChange={(e) => setStatus(e.target.value as Status)}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
        )}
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
