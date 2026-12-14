/** 진행률(%) = done ÷ 전체 × 100, 정수 반올림. 전체가 0이면 0. */
export function calcProgress(done: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((done / total) * 100);
}

/** 1년 목표 진행률 = 연결된 주간 계획 진행률의 산술 평균, 정수 반올림. 계획이 없으면 0. */
export function calcAverageProgress(progresses: number[]): number {
  if (progresses.length === 0) return 0;
  return Math.round(progresses.reduce((sum, p) => sum + p, 0) / progresses.length);
}
