"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { TodoWithNames } from "@/lib/schemas";

type Props = {
  todo: TodoWithNames;
  onEdit?: () => void;
  onDelete?: () => void;
};

/** 카드 겉모양. 드래그 중 오버레이에서도 그대로 쓴다. */
export function TodoCardView({ todo, onEdit, onDelete, dragging }: Props & { dragging?: boolean }) {
  return (
    <div
      className={`rounded-xl border border-gray-200 bg-white p-3 shadow-sm ${dragging ? "rotate-1 shadow-lg ring-2 ring-blue-400" : ""}`}
    >
      <p className={`break-words text-sm font-medium ${todo.status === "done" ? "text-gray-400 line-through" : ""}`}>
        {todo.title}
      </p>
      {(todo.weeklyPlanTitle || todo.goalTitle) && (
        <div className="mt-1.5 flex flex-wrap gap-1 text-xs">
          {todo.weeklyPlanTitle && (
            <span className="max-w-full truncate rounded bg-blue-50 px-1.5 py-0.5 text-blue-700" title="주간 계획">
              📅 {todo.weeklyPlanTitle}
            </span>
          )}
          {todo.goalTitle && (
            <span className="max-w-full truncate rounded bg-violet-50 px-1.5 py-0.5 text-violet-700" title="1년 목표">
              🎯 {todo.goalTitle}
            </span>
          )}
        </div>
      )}
      {(onEdit || onDelete) && (
        <div className="mt-2 flex items-center justify-end">
          <span
            className="flex shrink-0 gap-1"
            // 버튼을 누를 때 카드 드래그(마우스·터치·키보드)가 시작되지 않게 막는다
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <button type="button" className="btn-ghost" onClick={onEdit}>
              수정
            </button>
            <button type="button" className="btn-ghost text-red-600" onClick={onDelete}>
              삭제
            </button>
          </span>
        </div>
      )}
    </div>
  );
}

export function TodoCard(props: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: props.todo.id });
  return (
    <li
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      // manipulation: 일반 스와이프는 스크롤, 길게 누르면(TouchSensor delay) 드래그
      style={{ touchAction: "manipulation", transform: CSS.Translate.toString(transform), transition }}
      className={`cursor-grab list-none outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${isDragging ? "opacity-30" : ""}`}
    >
      <TodoCardView {...props} />
    </li>
  );
}
