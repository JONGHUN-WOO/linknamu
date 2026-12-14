/**
 * 날짜는 모두 "YYYY-MM-DD" 문자열로 다룬다.
 * Date 객체를 저장하면 UTC/KST 차이로 하루가 밀리기 쉬우므로,
 * 계산할 때만 UTC 자정 기준 Date로 바꿨다가 다시 문자열로 돌려준다.
 */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function toUtc(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

function fromUtc(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** 한국 시간 기준 오늘 날짜 */
export function todayKST(now: Date = new Date()): string {
  // en-CA 로케일은 YYYY-MM-DD 형식으로 출력한다.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function addDays(date: string, days: number): string {
  const d = toUtc(date);
  d.setUTCDate(d.getUTCDate() + days);
  return fromUtc(d);
}

/** 해당 날짜가 속한 주의 월요일 */
export function weekStartOf(date: string): string {
  const day = toUtc(date).getUTCDay(); // 0=일 ... 6=토
  const diff = day === 0 ? -6 : 1 - day;
  return addDays(date, diff);
}

/** 해당 날짜가 속한 주의 일요일 */
export function weekEndOf(date: string): string {
  return addDays(weekStartOf(date), 6);
}
