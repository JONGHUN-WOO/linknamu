# 할 일 관리 앱 구현 계획

> 상태: **P0 + P1 (Phase 0–5) + 대시보드 + GitHub 로그인 구현 완료**, 2026-12-14. 실제 GitHub 왕복 확인과 배포(Phase 6)는 사용자 몫
> 근거 문서: `05/docs/PRD.md`
> 확정된 결정: Next.js 16 (App Router) + TypeScript + Tailwind + MongoDB Atlas + Vercel / 단일 사용자, 로그인 없음

---

## 1. 요구 사항 요약

| 구분 | 내용 | PRD 위치 |
|---|---|---|
| P0 | 할 일 CRUD (제목·날짜 필수, 주간 계획 연결 선택) | PRD.md:29-33 |
| P0 | 상태 `todo`/`doing`/`done`, 기본값 `todo` | PRD.md:34-37 |
| P0 | 3컬럼 보드 + 드래그 앤 드롭 상태 변경, 실패 시 롤백 + 오류 표시, 모바일 터치 | PRD.md:38-42 |
| P0 | 주간 계획·1년 목표 CRUD | PRD.md:43-47 |
| P0 | 할 일 → 주간 계획 → 1년 목표 (N:1), 상위 삭제 시 하위는 연결만 해제 | PRD.md:48-52 |
| P0 | 주간 진행률 = done ÷ 전체 × 100, 0개면 0%, 모든 변경 시 자동 반영 | PRD.md:53-56 |
| P1 | 1년 목표 진행률(주간 진행률 평균), 프로그레스 바, 컬럼 내 순서 변경, 필터, 카드에 상위 항목 이름 표시 | PRD.md:58-62 |

## 2. 핵심 설계 결정

1. **진행률은 저장하지 않고 조회할 때 계산한다.** 주간 계획에 `progress` 필드를 두지 않는다. 조회할 때 MongoDB aggregation으로 연결된 todos를 세서 계산한다. 할 일 생성·삭제·상태 변경·연결 변경 등 어떤 경로로 바뀌어도 값이 어긋날 일이 없다. 그래서 PRD의 "자동 재계산"이 구조적으로 보장된다.
   - 다른 안: 할 일이 바뀔 때마다 주간 계획의 카운터를 갱신하는 방식. 쓰기 경로 4곳을 빠짐없이 챙겨야 하고 어긋날 위험이 있어 쓰지 않는다. 단일 사용자 규모에서는 매번 계산해도 성능 문제가 없다.
2. **날짜는 `YYYY-MM-DD` 문자열로 저장한다.** Date 객체를 쓰면 UTC와 KST 차이로 하루가 밀리는 버그가 생기기 쉽다. 주의 시작은 월요일로 하고, `weekEnd = weekStart + 6일`이다.
3. **API는 Route Handlers(`src/app/api/**/route.ts`)로 만든다.** 링크나무의 `src/app/api/clicks` 패턴과 같다. 드래그 앤 드롭의 낙관적 업데이트와 롤백은 클라이언트 `fetch`로 처리하는 편이 가장 단순하다.
4. **드래그 앤 드롭은 `@dnd-kit/core` + `@dnd-kit/sortable`을 쓴다.** TouchSensor로 모바일을 지원하고, P1의 컬럼 내 순서 변경까지 같은 라이브러리로 처리할 수 있다.
5. **입력 검증은 `zod`로 한다.** API 경계에서 parse하고, 같은 스키마에서 TypeScript 타입을 뽑아 쓴다.

## 3. 데이터 모델 (MongoDB)

```ts
// goals
{ _id: ObjectId, title: string, year: number, createdAt: Date }

// weeklyPlans
{ _id: ObjectId, title: string, weekStart: "YYYY-MM-DD", weekEnd: "YYYY-MM-DD",
  goalId: ObjectId | null, createdAt: Date }

// todos
{ _id: ObjectId, title: string, date: "YYYY-MM-DD",
  status: "todo" | "doing" | "done", weeklyPlanId: ObjectId | null,
  order: number,   // P1 컬럼 내 순서. P0부터 필드는 둔다
  createdAt: Date }
```

인덱스: `todos { date: 1, status: 1, order: 1 }`, `todos { weeklyPlanId: 1 }`, `weeklyPlans { goalId: 1 }`, `weeklyPlans { weekStart: 1 }`

상위 삭제 규칙 (PRD.md:52):
- 주간 계획 삭제 → `todos.updateMany({ weeklyPlanId: id }, { $set: { weeklyPlanId: null } })` 후 삭제
- 1년 목표 삭제 → `weeklyPlans.updateMany({ goalId: id }, { $set: { goalId: null } })` 후 삭제

## 4. 파일 구조

```
05/
├─ .env.local                     # MONGODB_URI, MONGODB_DB (커밋 금지)
├─ src/
│  ├─ app/
│  │  ├─ layout.tsx               # 하단 탭 네비게이션 (보드 / 주간 / 목표)
│  │  ├─ page.tsx                 # → /board 리다이렉트
│  │  ├─ board/page.tsx           # 일일 보드 (?date=YYYY-MM-DD, 기본 오늘)
│  │  ├─ weekly/page.tsx          # 주간 계획 목록 + 진행률
│  │  ├─ goals/page.tsx           # 1년 목표 목록 (+P1 진행률)
│  │  └─ api/
│  │     ├─ todos/route.ts               # GET ?date=&weeklyPlanId=&status=, POST
│  │     ├─ todos/[id]/route.ts          # PATCH(제목·날짜·상태·연결·order), DELETE
│  │     ├─ weekly-plans/route.ts        # GET(진행률 포함), POST
│  │     ├─ weekly-plans/[id]/route.ts   # PATCH, DELETE(하위 연결 해제)
│  │     ├─ goals/route.ts               # GET(+P1 진행률), POST
│  │     └─ goals/[id]/route.ts          # PATCH, DELETE(하위 연결 해제)
│  ├─ components/
│  │  ├─ Board.tsx                # DndContext, 3컬럼, 낙관적 업데이트/롤백
│  │  ├─ BoardColumn.tsx
│  │  ├─ TodoCard.tsx
│  │  ├─ TodoForm.tsx             # 생성/수정 모달
│  │  ├─ WeeklyPlanForm.tsx / GoalForm.tsx
│  │  ├─ ProgressBar.tsx          # P1
│  │  ├─ ConfirmDialog.tsx        # 삭제 확인 (PRD.md:33)
│  │  └─ Toast.tsx                # 저장 실패 오류 표시 (PRD.md:41)
│  └─ lib/
│     ├─ mongodb.ts               # 클라이언트 싱글턴 (링크나무 src/lib/mongodb.ts 재사용)
│     ├─ schemas.ts               # zod 스키마 + 타입
│     ├─ dates.ts                 # 오늘(KST), 주 시작/종료 계산
│     ├─ progress.ts              # 순수 함수: calcProgress(done, total)
│     └─ repo/{todos,weeklyPlans,goals}.ts   # DB 접근 + aggregation
└─ tests/ (vitest)
```

## 5. 구현 단계

### Phase 0. 프로젝트 세팅
- `05/`에 create-next-app(TypeScript, Tailwind, App Router, `src/`)으로 프로젝트를 만든다. `05/.omc`가 있으면 충돌하므로 임시로 옮기거나 빈 폴더에 생성한 뒤 옮긴다. `docs/`는 그대로 둬도 된다.
- 의존성: `mongodb zod @dnd-kit/core @dnd-kit/sortable @dnd-kit/utilities`, dev: `vitest mongodb-memory-server`
- `.env.local` 작성, `.gitignore`에 `.env*.local`이 들어 있는지 확인
- **완료 기준:** `npm run dev`로 빈 페이지가 뜨고, `npm run build`가 통과한다.

### Phase 1. 데이터 계층
- `lib/schemas.ts`, `lib/dates.ts`, `lib/progress.ts`, `lib/repo/*`
- 주간 계획 진행률 aggregation: `weeklyPlans`에서 `$lookup todos`로 `total`과 `done`을 센 뒤 `calcProgress`를 적용한다.
- **완료 기준:** vitest 단위 테스트가 통과한다. `calcProgress(0,0)=0`, `(1,3)=33`, `(3,3)=100`. 반올림은 정수로 한다. 주 계산은 일요일 입력 시 그 주 월요일을 반환한다.

### Phase 2. API
- 6개 route 파일 구현. 잘못된 입력은 400(zod 에러 메시지 포함), 없는 id는 404, ObjectId 형식 오류는 400으로 응답한다.
- 할 일을 만들 때 `status` 기본값은 `todo`이다. 요청에 status가 있어도 생성 시에는 무시한다.
- **완료 기준:** mongodb-memory-server 기반 통합 테스트가 통과한다.
  - 할 일 생성 → status가 `todo`이다
  - 제목 또는 날짜가 빠지면 400
  - 주간 계획 삭제 → 연결된 할 일은 남아 있고 `weeklyPlanId === null`이다
  - 1년 목표 삭제 → 주간 계획은 남아 있고 `goalId === null`이다
  - 할 일 status를 done으로 바꾸면 주간 계획 GET의 진행률이 그 즉시 바뀐다

### Phase 3. 일일 보드 + 드래그 앤 드롭
- `/board?date=`: 날짜 이동(이전/다음/오늘), todo/doing/done 3컬럼
- dnd-kit 센서: `MouseSensor({ activationConstraint: { distance: 5 } })` (구현 시 PointerSensor에서 변경, 10장 참고) + `TouchSensor({ activationConstraint: { delay: 200, tolerance: 5 } })`. 모바일에서 스크롤과 드래그가 충돌하지 않게 하기 위한 값이다.
- 드롭하면 로컬 상태를 바로 바꾸고 `PATCH /api/todos/:id`를 보낸다. 실패하면 이전 상태로 되돌리고 Toast로 "저장에 실패했습니다"를 표시한다.
- 할 일 생성/수정 모달과 삭제 확인 다이얼로그
- 모바일 우선: 375px에서는 컬럼을 세로로 쌓거나 가로 스크롤한다. 구현할 때 하나로 정하되, 카드가 컬럼 사이를 오갈 수 있어야 한다.
- **완료 기준:** 아래 검증 단계 E2E 1~4가 통과한다.

### Phase 4. 주간 계획 · 1년 목표 화면
- `/weekly`: 주간 계획 CRUD. 시작일은 날짜 선택기로 고르고 자동으로 월요일에 맞춘다. 1년 목표 연결 선택, 진행률 % 표시.
- `/goals`: 1년 목표 CRUD(제목, 연도)
- 할 일 폼에서 주간 계획 선택 또는 연결 해제
- **완료 기준:** 할 일 3개 중 1개를 done으로 옮긴 뒤 `/weekly`를 열면 33%가 보인다. 연결된 할 일이 0개인 계획은 0%로 보인다.

### Phase 5. P1 기능 (P0 완료 후)
1. 1년 목표 진행률 = 연결된 주간 계획 진행률의 산술 평균. 주간 계획이 0개면 0%이다.
2. `ProgressBar`를 주간·목표 화면에 붙인다.
3. 컬럼 내 순서 변경: `@dnd-kit/sortable`로 하고 `order` 값을 갱신한다. 영향받는 카드들을 `PATCH /api/todos/reorder` 한 번으로 일괄 저장한다.
4. 필터: `/board`와 할 일 목록에서 날짜, 주간 계획, 상태로 거른다(쿼리스트링).
5. 카드에 주간 계획명과 1년 목표명을 표시한다. todos 조회 시 `$lookup` 2단계로 가져온다.

### Phase 6. 배포
- Vercel 프로젝트 Root Directory를 `05`로 설정하고, 환경변수에 `MONGODB_URI`를 넣는다.
- MongoDB Atlas Network Access에 `0.0.0.0/0`을 추가한다(Vercel은 IP가 고정되지 않음).
- 로그인이 없으므로 URL이 공개되면 누구나 수정할 수 있다. 후속 과제(아래 9장)를 참고한다.

## 6. 수용 기준 (테스트 가능)

- [ ] 제목이나 날짜 없이 할 일을 만들면 저장되지 않고 오류가 표시된다
- [ ] 새 할 일은 항상 todo 컬럼에 나타난다
- [ ] 카드를 다른 컬럼으로 드롭하면 새로고침 후에도 그 컬럼에 있다
- [ ] 네트워크를 끈 상태에서 드롭하면 카드가 원래 컬럼으로 돌아오고 오류 토스트가 뜬다
- [ ] 모바일(Chrome DevTools 터치 에뮬레이션, 실기기 1대)에서 길게 눌러 드래그할 수 있고, 일반 스와이프로는 페이지가 스크롤된다
- [ ] 삭제는 확인 다이얼로그에서 확인을 눌러야 실행된다
- [ ] 주간 계획을 삭제해도 연결된 할 일은 남고, 연결만 사라진다
- [ ] 1년 목표를 삭제해도 연결된 주간 계획은 남고, 연결만 사라진다
- [ ] 주간 진행률은 할 일 생성·삭제·상태 변경·연결 변경 직후 새로고침 없이(또는 화면 재진입 시) 정확한 값을 보인다
- [ ] 연결된 할 일이 0개인 주간 계획은 0%로 표시된다
- [ ] `npm run build`, `npx tsc --noEmit`, `npm run lint`, `npx vitest run`이 모두 통과한다
- [ ] `.env.local`이 git에 추적되지 않는다 (`git ls-files | grep env` 결과 없음)

## 7. 리스크와 대응

| 리스크 | 대응 |
|---|---|
| UTC/KST 차이로 날짜가 하루 밀림 | 날짜를 문자열로 저장하고, "오늘"은 `Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' })`로 계산한다. dates.ts 단위 테스트에서 경계값(23:59 KST)을 확인한다 |
| 모바일에서 드래그와 스크롤이 충돌 | TouchSensor delay 200ms + 카드에 `touch-action: manipulation`을 적용하고 실기기에서 확인한다 |
| 빠르게 연속 드롭할 때 응답 순서가 꼬여 잘못 롤백됨 | 카드별로 마지막 요청 id를 기록하고, 오래된 응답의 결과는 무시한다 |
| 개발 중 HMR로 Mongo 연결이 누수됨 | `global._mongoClientPromise` 싱글턴(링크나무 `src/lib/mongodb.ts` 방식)을 쓴다 |
| create-next-app이 `05/.omc`와 충돌 | Phase 0에서 임시로 옮기거나 다른 폴더에 생성한 뒤 옮긴다 |
| 로그인이 없어 URL이 노출되면 데이터가 변조될 수 있음 | MVP에서는 URL을 비공개로 유지하고, 후속 과제로 간단한 비밀번호 미들웨어를 둔다 |
| 05/가 링크나무 git 저장소 안에 있음 | 커밋 범위를 `05/`로 한정하고, 필요하면 별도 저장소로 분리할지 결정한다 |

## 8. 검증 단계

1. **정적 검사:** `npx tsc --noEmit && npm run lint && npm run build`
2. **단위 테스트:** `npx vitest run tests/unit` (progress, dates, zod 스키마)
3. **통합 테스트:** `npx vitest run tests/api` (mongodb-memory-server, Phase 2 완료 기준 5개 시나리오)
4. **수동 E2E (dev 서버):**
   1. 할 일 3개 생성 → 모두 todo 컬럼에 있다
   2. 1개를 doing, 1개를 done으로 드래그 → 새로고침 후에도 유지된다
   3. DevTools Offline 상태에서 드래그 → 롤백되고 토스트가 뜬다
   4. 375px 터치 에뮬레이션에서 드래그와 스크롤을 둘 다 확인한다
   5. 할 일 3개를 주간 계획에 연결하고 1개 done → `/weekly`에 33%
   6. 주간 계획 삭제 → 할 일 3개가 남아 있고 연결 표시가 없다
5. **배포 후:** Vercel URL에서 4-1, 4-2, 4-5를 다시 확인한다

## 9. 후속 과제 (범위 밖)

- 간단한 비밀번호 보호(미들웨어 + 쿠키)
- 다중 사용자 로그인(Auth.js): 모든 컬렉션에 `userId` 추가
- Playwright로 E2E 자동화

## 10. 구현 기록 (P0, 2026-12-14)

계획과 달라진 점:
- **드래그 센서:** PointerSensor 대신 MouseSensor를 쓴다. 터치 화면에서는 `pointerdown`이 먼저 발생해 PointerSensor가 제스처를 잡는데, 포인터 이벤트로는 브라우저의 기본 스크롤을 막을 수 없다. 그래서 `pointercancel`이 발생하고 드래그가 끊겼다(헤드리스 Chrome 375px 터치 에뮬레이션에서 재현). 이제 마우스는 MouseSensor(5px), 터치는 TouchSensor(200ms 길게 누르기)로 나눠 처리한다.
- **통합 테스트 DB:** 이 PC에는 VC++ 런타임이 없어 mongodb-memory-server의 mongod가 뜨지 않는다(종료 코드 0xC0000135). 그래서 `TEST_MONGODB_URI`를 주면 Atlas의 별도 DB `todo_test`를 쓰고, 테스트 사이에는 그 DB의 컬렉션을 비운다. VC++ 런타임을 설치하면 환경변수 없이 메모리 DB로 돈다.
- **`next.config.ts`:** 05/가 상위 링크나무 폴더(별도 lockfile) 안에 있어서 `turbopack.root`를 05/로 고정했다. 고정하기 전에는 빌드 산출물이 `05/05/.next`에 생겼다.
- **Cache Components 동작:** Next 16은 이전 화면을 숨긴 채(Activity) 유지한다. 화면에 다시 들어오면 effect가 다시 실행되므로, 주간 진행률과 보드는 재진입할 때마다 새로 불러온다.

검증 결과:
- `npm run lint`, `npm run typecheck`, `npm run build` 통과
- vitest 36개 통과: 단위 24개(progress·dates·schemas), API 12개(Atlas `todo_test`)
- 헤드리스 Chrome E2E 13개 통과(8장 4-1~4-6 + 입력 검증·삭제 확인·모바일 스와이프 스크롤). 스크립트는 프로젝트 밖(scratchpad)에 있다
- 실기기 터치 확인과 `/goals` 화면의 브라우저 테스트는 아직 하지 않았다(목표 API는 통합 테스트로 확인)

## 11. 구현 기록 (P1, 2026-12-14, Ralph)

- 컬럼 내 순서 변경: `PATCH /api/todos/reorder` 하나로 처리한다. 쓰기 전에 모두 검증하고(존재 여부, 같은 날짜·상태, 중복), 보드는 카드별 최신 요청 기준으로 롤백한다.
- 카드에 주간 계획·1년 목표 이름 표시: GET /api/todos에서 `$lookup` 2단계로 가져온다.
- 1년 목표 진행률: 연결된 주간 계획 진행률의 평균이고, 0% 계획도 평균에 포함한다.
- 할 일 목록: `/todos` 화면(하단 탭 "목록")에서 날짜·주간 계획(연결 없음 포함)·상태로 거르고, 필터는 URL 쿼리에 저장한다.
- 진행률 막대: `ProgressBar`를 주간 계획과 1년 목표 화면에 붙였다.
- 테스트: `npm test` 하나로 단위·API 53개가 돈다. API 테스트는 `.env.test.local`(커밋 안 됨)의 `TEST_MONGODB_URI`를 쓰고, 실행마다 따로 만든 DB를 끝나면 지운다. 브라우저 E2E 45개도 통과했다(스크립트는 프로젝트 밖에 있다).
- 남은 일: 배포(Phase 6), 실기기 터치 확인.

## 12. GitHub OAuth 로그인 (2026-12-14, Ralph, docs/LOGIN.md)

설정 방법은 `docs/GITHUB_OAUTH.md`, 환경변수 견본은 `.env.example`.

- **라우트**: `GET /auth/github`(state 쿠키 → GitHub 인가 화면), `GET /auth/github/callback`(state 확인 → code 교환 → GitHub 사용자 조회 → `users` upsert → 세션 쿠키), `POST /auth/logout`(DB 세션 삭제 + 쿠키 만료), `GET /api/me`. 외부 라이브러리 없이 `fetch`로 구현했다.
- **저장**: `users`에 githubId(유니크)·username·avatarUrl. `sessions`에는 토큰의 SHA-256 해시만 두고 30일 TTL. Client Secret은 `process.env.GITHUB_CLIENT_SECRET`으로만 읽는다.
- **접근 제한**: `src/proxy.ts`가 세션 쿠키가 없으면 화면은 `/login`, API는 401. 쿠키의 진위는 각 API의 `requireUser`가 DB로 확인하고, 그 401을 받으면 클라이언트가 `/login`으로 이동한다.
- **사용자별 데이터**: todos·weeklyPlans·goals에 `userId`(LOGIN.md의 user_id)를 저장하고, 저장소 함수가 모든 조회·수정·삭제를 `userId`로 좁힌다. 다른 사용자의 계획·목표에는 연결할 수 없다. 그 밖의 CRUD 동작(검증, 순서, 진행률 계산)은 바꾸지 않았다. 기존 API 테스트의 기대값도 그대로다.
- **마이그레이션**: `npm run migrate:user-id -- <github-username> [--dry-run]`이 userId 없는 기존 문서를 그 사용자에게 넘긴다. 그 사용자가 먼저 한 번 로그인해야 한다.
- **함께 고친 것**: `errorResponse`가 Next.js 내부 신호(빌드 때 요청 헤더를 읽는 라우트의 프리렌더 중단)까지 잡아 서버 오류로 기록하던 문제를 `unstable_rethrow`로 고쳤다. 간헐적으로 실패하던 API 테스트의 원인도 찾았다. Atlas 연결이 가끔 ECONNRESET으로 끊기면 앱의 단건 작업은 드라이버가 한 번 재시도해서 버티지만, 테스트 정리 단계의 `deleteMany`는 재시도 대상이 아니라 실패했다. 그래서 정리 단계만 네트워크 오류일 때 한 번 더 시도한다.
- **검증**: vitest 82개(OAuth 콜백은 GitHub 응답을 `fetch` 대역으로 흉내), 로그인 E2E 38개(헤드리스 Chrome, 375px 포함), 기존 E2E 전체를 로그인 상태로 다시 돌려 통과. lint·typecheck·build 통과.

남은 사용자 확인 항목:
1. GitHub에 OAuth App을 등록하고 `.env.local`에 `GITHUB_CLIENT_ID`·`GITHUB_CLIENT_SECRET`을 넣은 뒤 실제 GitHub로 로그인해 보기. 실제 GitHub와의 왕복은 자격 증명이 없어 아직 확인하지 못했다.
2. 첫 로그인 뒤 `npm run migrate:user-id -- <username>`으로 기존 할 일(현재 1개)을 내 계정으로 옮기기.
3. 배포 시 Vercel 환경변수에 같은 값 넣기, 배포용 OAuth App의 콜백 URL 등록.
