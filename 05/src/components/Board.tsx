"use client";

import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { arrayMove, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/client";
import { addDays, isValidDate, todayKST } from "@/lib/dates";
import { STATUSES, type Status, type Todo, type TodoWithNames, type WeeklyPlan } from "@/lib/schemas";
import { BoardColumn } from "./BoardColumn";
import { ConfirmDialog } from "./Modal";
import { TodoCard, TodoCardView } from "./TodoCard";
import { TodoForm, type TodoFormValues } from "./TodoForm";
import { useToast } from "./Toast";

export function Board() {
  const router = useRouter();
  const params = useSearchParams();
  const today = todayKST();
  const raw = params.get("date");
  const date = raw && isValidDate(raw) ? raw : today;

  const [todos, setTodos] = useState<TodoWithNames[]>([]);
  const [plans, setPlans] = useState<WeeklyPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [editing, setEditing] = useState<TodoWithNames | "new" | null>(null);
  const [deleting, setDeleting] = useState<TodoWithNames | null>(null);
  const { toast, show } = useToast();

  // 드롭 결과 롤백용: 서버가 마지막으로 확인해 준 상태·순서와, 카드별 최신 요청 번호
  const confirmed = useRef(new Map<string, Pick<Todo, "status" | "order">>());
  const latestReq = useRef(new Map<string, number>());
  const reqSeq = useRef(0);

  const fetchData = useCallback(
    () => Promise.all([api<TodoWithNames[]>(`/api/todos?date=${date}`), api<WeeklyPlan[]>("/api/weekly-plans")]),
    [date],
  );
  const apply = useCallback(([t, p]: [TodoWithNames[], WeeklyPlan[]]) => {
    confirmed.current = new Map(t.map((x) => [x.id, { status: x.status, order: x.order }]));
    setTodos(t);
    setPlans(p);
  }, []);
  const load = async () => apply(await fetchData());

  useEffect(() => {
    // 날짜를 빠르게 바꿨을 때 이전 날짜의 응답이 덮어쓰지 않도록 한다.
    let alive = true;
    fetchData()
      .then((d) => alive && apply(d))
      .catch((err) => alive && show(err instanceof Error ? err.message : "불러오지 못했습니다."))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [fetchData, apply, show]);

  const sensors = useSensors(
    // PointerSensor는 터치에서도 먼저 반응해 스크롤에 제스처를 뺏기므로, 마우스와 터치를 나눈다.
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const byStatus = useMemo(() => {
    const groups: Record<Status, TodoWithNames[]> = { todo: [], doing: [], done: [] };
    for (const t of todos) groups[t.status].push(t);
    for (const s of STATUSES) groups[s].sort((a, b) => a.order - b.order);
    return groups;
  }, [todos]);

  const patchLocal = (changes: Map<string, Partial<Todo>>) =>
    setTodos((list) => list.map((t) => (changes.has(t.id) ? { ...t, ...changes.get(t.id) } : t)));

  /** 화면을 먼저 바꾸고 서버에 저장한다. 실패하면 서버가 마지막으로 확인해 준 값으로 되돌린다. */
  async function optimistic(changes: Map<string, Partial<Todo>>, save: () => Promise<Todo[]>) {
    patchLocal(changes);
    const seq = ++reqSeq.current;
    for (const id of changes.keys()) latestReq.current.set(id, seq);
    const isLatest = (id: string) => latestReq.current.get(id) === seq;
    try {
      const saved = await save();
      // 더 새 요청이 있는 카드는 그 요청의 응답이 확정값을 정한다 (늦게 도착한 옛 응답으로 덮지 않는다).
      const fresh = saved.filter((t) => isLatest(t.id));
      for (const t of fresh) confirmed.current.set(t.id, { status: t.status, order: t.order });
      patchLocal(new Map(fresh.map((t) => [t.id, { status: t.status, order: t.order }])));
    } catch {
      // 같은 카드에 더 새 요청이 있으면 그 결과에 맡긴다.
      const revert = [...changes.keys()].filter(isLatest);
      if (revert.length === 0) return;
      const restore = new Map<string, Partial<Todo>>();
      for (const id of revert) {
        const last = confirmed.current.get(id);
        if (last) restore.set(id, last);
      }
      patchLocal(restore);
      show("저장에 실패했습니다. 원래 자리로 되돌렸어요.");
    }
  }

  /** 다른 컬럼으로 이동: 상태를 바꾸고 그 컬럼 맨 아래로 */
  const moveTodo = (id: string, to: Status) =>
    optimistic(new Map([[id, { status: to, order: Date.now() }]]), async () => [
      await api<Todo>(`/api/todos/${id}`, { method: "PATCH", body: { status: to } }),
    ]);

  /** 같은 컬럼 안에서 순서 변경: ids 순서대로 0,1,2... */
  const reorderColumn = (ids: string[]) =>
    optimistic(new Map(ids.map((id, order) => [id, { order }])), () =>
      api<Todo[]>("/api/todos/reorder", { method: "PATCH", body: { ids } }),
    );

  function handleDragStart(e: DragStartEvent) {
    setActiveId(String(e.active.id));
  }

  function handleDragEnd(e: DragEndEvent) {
    setActiveId(null);
    const id = String(e.active.id);
    const overId = e.over ? String(e.over.id) : null;
    const todo = todos.find((t) => t.id === id);
    if (!todo || !overId) return;

    // 컬럼 빈 곳에 놓으면 컬럼 id(status), 카드 위에 놓으면 카드 id가 온다.
    const overIsColumn = (STATUSES as readonly string[]).includes(overId);
    const to = overIsColumn ? (overId as Status) : todos.find((t) => t.id === overId)?.status;
    if (!to) return;
    if (to !== todo.status) return moveTodo(id, to);
    if (overIsColumn || overId === id) return;

    const column = byStatus[to].map((t) => t.id);
    reorderColumn(arrayMove(column, column.indexOf(id), column.indexOf(overId)));
  }

  async function saveTodo(values: TodoFormValues) {
    if (editing === "new") {
      await api<Todo>("/api/todos", { method: "POST", body: values });
    } else if (editing) {
      await api<Todo>(`/api/todos/${editing.id}`, { method: "PATCH", body: values });
    }
    await load();
  }

  async function confirmDelete() {
    if (!deleting) return;
    const target = deleting;
    setDeleting(null);
    try {
      await api(`/api/todos/${target.id}`, { method: "DELETE" });
      setTodos((list) => list.filter((t) => t.id !== target.id));
    } catch (err) {
      show(err instanceof Error ? err.message : "삭제에 실패했습니다.");
    }
  }

  const goTo = (d: string) => router.push(`/board?date=${d}`);
  const active = activeId ? todos.find((t) => t.id === activeId) : undefined;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <button type="button" className="btn-secondary" onClick={() => goTo(addDays(date, -1))} aria-label="이전 날">
          ‹
        </button>
        <div className="flex flex-col items-center">
          <input
            type="date"
            value={date}
            onChange={(e) => e.target.value && goTo(e.target.value)}
            className="rounded-lg border-0 bg-transparent text-center text-base font-semibold"
            aria-label="날짜 선택"
          />
          {date !== today && (
            <button type="button" className="text-xs text-blue-600" onClick={() => goTo(today)}>
              오늘로
            </button>
          )}
        </div>
        <button type="button" className="btn-secondary" onClick={() => goTo(addDays(date, 1))} aria-label="다음 날">
          ›
        </button>
      </div>

      <button type="button" className="btn-primary w-full" onClick={() => setEditing("new")}>
        + 할 일 추가
      </button>

      {loading && todos.length === 0 ? (
        <p className="py-10 text-center text-sm text-gray-400">불러오는 중…</p>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragCancel={() => setActiveId(null)}
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {STATUSES.map((s) => (
              <BoardColumn key={s} status={s} ids={byStatus[s].map((t) => t.id)}>
                {byStatus[s].map((t) => (
                  <TodoCard
                    key={t.id}
                    todo={t}
                    onEdit={() => setEditing(t)}
                    onDelete={() => setDeleting(t)}
                  />
                ))}
              </BoardColumn>
            ))}
          </div>
          <DragOverlay>{active ? <TodoCardView todo={active} dragging /> : null}</DragOverlay>
        </DndContext>
      )}

      {editing && (
        <TodoForm
          todo={editing === "new" ? undefined : editing}
          defaultDate={date}
          plans={plans}
          onSubmit={saveTodo}
          onClose={() => setEditing(null)}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title="할 일 삭제"
          message={`"${deleting.title}"을(를) 삭제할까요? 되돌릴 수 없습니다.`}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
      {toast}
    </div>
  );
}
