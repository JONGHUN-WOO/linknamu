"use client";

import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import type { ReactNode } from "react";
import { STATUS_LABEL } from "@/lib/client";
import type { Status } from "@/lib/schemas";

const ACCENT: Record<Status, string> = {
  todo: "bg-gray-400",
  doing: "bg-amber-400",
  done: "bg-emerald-500",
};

export function BoardColumn({ status, ids, children }: { status: Status; ids: string[]; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section
      ref={setNodeRef}
      aria-label={STATUS_LABEL[status]}
      className={`flex min-h-32 flex-col rounded-2xl p-3 transition-colors ${isOver ? "bg-blue-50 ring-2 ring-blue-300" : "bg-gray-100"}`}
    >
      <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-700">
        <span className={`h-2 w-2 rounded-full ${ACCENT[status]}`} />
        {STATUS_LABEL[status]}
        <span className="text-gray-400">{ids.length}</span>
      </h2>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ul className="flex flex-1 flex-col gap-2">{children}</ul>
      </SortableContext>
    </section>
  );
}
