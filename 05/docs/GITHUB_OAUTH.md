# GitHub 로그인 설정

이 앱은 GitHub 계정으로 로그인합니다. GitHub에 OAuth App을 하나 등록하고, 받은 Client ID와 Client Secret을 환경변수로 넣으면 됩니다.

## 1. GitHub에 OAuth App 등록

1. GitHub에 로그인한 뒤 **Settings → Developer settings → OAuth Apps → New OAuth App**으로 갑니다.
   바로 가기: https://github.com/settings/applications/new
2. 각 칸을 다음과 같이 채웁니다.

| 칸 | 로컬 개발 | 배포 (예: Vercel) |
|---|---|---|
| Application name | 아무 이름 (예: 할 일 관리 - 로컬) | 아무 이름 (예: 할 일 관리) |
| Homepage URL | `http://localhost:3001` | `https://<배포 주소>` |
| Authorization callback URL | `http://localhost:3001/auth/github/callback` | `https://<배포 주소>/auth/github/callback` |
| Enable Device Flow | 체크하지 않음 | 체크하지 않음 |

3. **Register application**을 누르면 **Client ID**가 보입니다.
4. **Generate a new client secret**을 눌러 **Client Secret**을 만듭니다. 이 값은 이 화면에서 한 번만 보이니 바로 복사하세요.

### 포트와 주소를 맞추세요

- 콜백 URL의 **호스트와 포트**는 실제로 앱을 여는 주소와 같아야 합니다. `npm run dev`가 3001번에서 떴다면 `http://localhost:3001/...`, 3000번이면 `http://localhost:3000/...`입니다. 다르면 GitHub가 `redirect_uri is not associated with this application` 오류를 보여 줍니다.
- OAuth App 하나에는 콜백 URL을 하나만 넣을 수 있습니다. 로컬과 배포용 App을 따로 만드는 것이 편합니다.

## 2. 환경변수 넣기

`.env.example`을 `.env.local`로 복사하고 값을 채웁니다. `.env.local`은 git에 올라가지 않습니다.

```bash
cp .env.example .env.local
```

```
MONGODB_URI=...            # Atlas 연결 문자열 (MONGODB_URL이라는 이름도 읽습니다)
MONGODB_DB=todo_app
GITHUB_CLIENT_ID=...       # 1-3에서 본 값
GITHUB_CLIENT_SECRET=...   # 1-4에서 만든 값
```

- Client Secret은 코드나 git에 넣지 마세요. 이 앱은 `process.env.GITHUB_CLIENT_SECRET`으로만 읽습니다.
- 값을 바꾼 뒤에는 개발 서버를 다시 시작해야 합니다 (`Ctrl+C` 후 `npm run dev`).
- 배포할 때는 Vercel의 **Project Settings → Environment Variables**에 같은 네 값을 넣습니다.

두 값 중 하나라도 비어 있으면 로그인 화면에 "GitHub 로그인이 아직 설정되지 않았습니다"라는 안내가 나옵니다.

## 3. 로그인 확인

1. `npm run dev`로 서버를 켜고 브라우저에서 엽니다. 로그인하지 않았으므로 `/login`으로 이동합니다.
2. **GitHub로 로그인**을 누르고 GitHub 화면에서 **Authorize**를 누릅니다.
3. 대시보드로 돌아오고, 화면 위쪽에 GitHub 아바타와 username이 보이면 성공입니다.
4. **로그아웃**을 누르면 세션이 DB에서 지워지고 `/login`으로 돌아갑니다.

## 4. 로그인 전에 만든 데이터 옮기기 (한 번만)

로그인 기능이 생기기 전에 만든 할 일·주간 계획·1년 목표에는 주인(`userId`)이 없어서, 로그인한 뒤에는 보이지 않습니다. 아래 순서로 내 계정에 넘겨 주세요.

1. 위 3번대로 GitHub로 **한 번 로그인**합니다. 그래야 내 계정이 `users`에 저장됩니다.
2. 옮길 건수만 먼저 확인합니다. 아무것도 바뀌지 않습니다.
   ```bash
   npm run migrate:user-id -- <내 GitHub username> --dry-run
   ```
3. 실제로 옮깁니다.
   ```bash
   npm run migrate:user-id -- <내 GitHub username>
   ```
4. 화면을 새로 고치면 예전 데이터가 보입니다.

- 이미 주인이 있는 데이터는 건드리지 않으므로, 여러 번 실행해도 안전합니다.
- 스크립트는 `.env.local`의 DB 설정을 그대로 씁니다.

## 동작 방식 (참고)

| 경로 | 하는 일 |
|---|---|
| `GET /auth/github` | 임의의 `state` 값을 쿠키에 두고 GitHub 로그인 화면으로 보냅니다. |
| `GET /auth/github/callback` | `state`를 확인하고, `code`를 토큰으로 바꾼 뒤 GitHub 사용자 정보(username, avatar_url)를 `users`에 저장합니다. 세션을 만들고 쿠키를 준 뒤 대시보드로 보냅니다. |
| `POST /auth/logout` | `sessions`에서 세션을 지우고 쿠키를 만료시킨 뒤 `/login`으로 보냅니다. |
| `GET /api/me` | 로그인한 사용자의 username과 아바타 주소를 돌려줍니다. |

- **세션**: 쿠키에는 임의의 긴 토큰이 들어가고, DB(`sessions`)에는 그 토큰의 SHA-256 해시만 저장합니다. 쿠키는 `HttpOnly`, `SameSite=Lax`이고, 배포 환경에서는 `Secure`가 붙습니다. 30일이 지나면 만료되고 MongoDB가 자동으로 지웁니다.
- **접근 제한**: 세션 쿠키가 없으면 화면은 `/login`으로, API는 `401`을 돌려줍니다 (`src/proxy.ts`). 쿠키가 진짜인지는 각 API가 DB로 다시 확인합니다.
- **데이터 분리**: 할 일·주간 계획·1년 목표에는 만든 사람의 `userId`가 저장되고, 모든 조회·수정·삭제는 자기 데이터로만 좁혀집니다. 다른 사람의 주간 계획이나 목표에 내 데이터를 연결할 수도 없습니다.
- **요청 권한(scope)**: `read:user`만 요청합니다. 공개 프로필만 읽고, 저장소 등에는 접근하지 않습니다.

## 문제 해결

| 증상 | 원인과 해결 |
|---|---|
| GitHub 화면에 `redirect_uri is not associated with this application` | OAuth App의 Authorization callback URL과 실제 주소(특히 포트)가 다릅니다. 1번 표를 다시 확인하세요. |
| 로그인 화면에 "설정되지 않았습니다" | `GITHUB_CLIENT_ID` 또는 `GITHUB_CLIENT_SECRET`이 비어 있습니다. `.env.local`을 고치고 서버를 다시 시작하세요. |
| 로그인 화면에 "사용자 정보를 가져오지 못했습니다" | Client Secret이 틀렸거나 재발급되었습니다. 새 Secret을 넣고 서버를 다시 시작하세요. 서버 터미널에 자세한 이유가 찍힙니다. |
| 로그인 화면에 "만료되었거나 올바르지 않습니다" | 로그인 버튼을 누르고 10분이 지났거나, 다른 탭에서 로그인을 다시 시작했습니다. 다시 시도하세요. |
| 로그인했는데 예전 할 일이 안 보임 | 4번 마이그레이션을 실행하세요. |
