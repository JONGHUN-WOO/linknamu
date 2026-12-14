import { z } from "zod";
import { isValidDate } from "./dates";

export const STATUSES = ["todo", "doing", "done"] as const;
export const statusSchema = z.enum(STATUSES);
export type Status = z.infer<typeof statusSchema>;

const title = z.string().trim().min(1, "제목을 입력하세요.").max(200, "제목은 200자 이하로 입력하세요.");
const date = z.string().refine(isValidDate, "날짜는 YYYY-MM-DD 형식이어야 합니다.");
/** ObjectId 문자열 또는 null(연결 해제) */
const refId = z.string().regex(/^[0-9a-f]{24}$/i, "잘못된 id 형식입니다.").nullable();

const atLeastOne = (v: object) => Object.keys(v).length > 0;
const atLeastOneMsg = "변경할 항목이 없습니다.";

// 할 일: 생성 시 status는 받지 않는다 (항상 todo로 시작)
export const todoCreateSchema = z.object({
  title,
  date,
  weeklyPlanId: refId.optional(),
});
export const todoUpdateSchema = z
  .object({
    title: title.optional(),
    date: date.optional(),
    status: statusSchema.optional(),
    weeklyPlanId: refId.optional(),
  })
  .strict()
  .refine(atLeastOne, atLeastOneMsg);

// 같은 컬럼(같은 날짜·상태) 안의 순서 변경: 배열 순서가 곧 새 순서
export const todoReorderSchema = z.object({
  ids: z
    .array(z.string().regex(/^[0-9a-f]{24}$/i, "잘못된 id 형식입니다."))
    .min(1, "순서를 바꿀 할 일이 없습니다.")
    .refine((ids) => new Set(ids).size === ids.length, "같은 할 일이 두 번 들어 있습니다."),
});

// 주간 계획: weekStart로 아무 날짜나 받으면 그 주 월요일로 맞춘다
export const weeklyPlanCreateSchema = z.object({
  title,
  weekStart: date,
  goalId: refId.optional(),
});
export const weeklyPlanUpdateSchema = z
  .object({
    title: title.optional(),
    weekStart: date.optional(),
    goalId: refId.optional(),
  })
  .strict()
  .refine(atLeastOne, atLeastOneMsg);

// 1년 목표
const year = z.number().int("연도는 정수여야 합니다.").min(2000).max(2100);
export const goalCreateSchema = z.object({ title, year });
export const goalUpdateSchema = z
  .object({ title: title.optional(), year: year.optional() })
  .strict()
  .refine(atLeastOne, atLeastOneMsg);

// 클라이언트에 내려주는 형태
export type Todo = {
  id: string;
  title: string;
  date: string;
  status: Status;
  weeklyPlanId: string | null;
  order: number;
};
/** 목록 조회(GET /api/todos) 응답: 연결된 주간 계획·1년 목표 이름 포함 */
export type TodoWithNames = Todo & { weeklyPlanTitle: string | null; goalTitle: string | null };
export type WeeklyPlan = {
  id: string;
  title: string;
  weekStart: string;
  weekEnd: string;
  goalId: string | null;
  total: number;
  done: number;
  progress: number;
};
export type Goal = { id: string; title: string; year: number };
/** 목록 조회(GET /api/goals) 응답: 연결된 주간 계획 수와 그 진행률 평균 */
export type GoalWithProgress = Goal & { planCount: number; progress: number };
