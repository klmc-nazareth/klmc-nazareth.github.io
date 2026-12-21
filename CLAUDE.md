# 나사렛성가대 수첩 — 작업 안내

성가대원용 모바일 웹 수첩. 빌드 도구·프레임워크 없이 순수 HTML/CSS/JS와 Google Apps Script로 돈다. 사용자에게는 한국어로 답한다.

## 어디를 고치나

- `frontend/` — 화면 (GitHub Pages). 기능별로 `scripts/*.js`, `styles/*.css`
- `backend/` — 서버 (Apps Script). 기능별로 `00_config` `01_auth` `02_members` `03_worship` `04_profile` `05_admin` `06_content` `07_sheet_menu` `99_api`
- 데이터는 구글 시트에만 있다. 시트 탭·열 정의는 `backend/00_config.gs` 맨 위 주석
- 화면 → 서버 호출: `frontend/scripts/api.js` → `backend/99_api.gs`의 `doPost`

`README.md`는 길다. 통째로 읽지 말고 `grep -n '^## ' README.md`로 필요한 절만 읽는다. 파일별 역할은 「프론트엔드 파일 구성」「백엔드 파일 구성」에 있다.

## 꼭 지킬 것

- **저장소가 공개다.** 단원 이름·전화·주소·생년월일·사진, 비밀번호·토큰을 코드·커밋·로그·예시에 넣지 않는다. 예시는 가짜 값으로.
- CSS·JS를 고치면 `frontend/index.html`의 모든 `?v=`와 `frontend/sw.js`의 `ASSET_VERSION`을 같은 새 값으로 올린다. 파일을 추가하면 `index.html`과 `sw.js` 목록에 모두 넣는다.
- JS와 `.gs`는 모두 전역을 공유한다(모듈 아님). 새 함수·상수 이름이 겹치지 않는지 먼저 검색한다.
- 다른 파일의 값을 쓰는 최상위 `const`는 `00_config.gs`에만 둔다.
- 서버 내부 함수는 이름 끝에 `_`를 붙인다. 안 붙이면 외부에서 호출될 수 있다.
- 새 API는 토큰 확인(관리자 기능은 `adminAuth_`)을 거치고, 시트 쓰기는 `withScriptLock_` 안에서 한다.
- 시트 열 순서, API 요청·응답 형식은 요청이 없으면 바꾸지 않는다. 바꾸면 화면·서버·README를 함께 맞춘다.
- `backend/Index.html`은 리다이렉트 페이지다. 화면 수정 때 건드리지 않는다.
- **모든 모달·바텀시트(단원 상세, 찬양 상세, 통계 명단 시트 등 새로 추가되는 시트 포함)는 모바일에서 위에서 아래로 스와이프해 닫을 수 있어야 한다(`directory.js`의 `mmSheet` / `worship.js`의 `wmSheet` 패턴 참고, 본문 스크롤이 최상단(`scrollTop <= 0`)일 때만 아래로 당겨 닫기 동작).**

## 확인과 배포

- 자동 테스트는 없다. 화면은 390px·320px 폭에서 열어 보고 콘솔 오류가 없는지 확인한다. 확인하지 못한 것은 그렇다고 말한다.
- 화면: `main`에 올리면 자동 배포. 서버: 브랜치 → PR → 머지 후 사람이 Actions에서 `check` → `deploy` (`docs/apps-script-deploy.md`)
- 서버와 화면을 함께 바꾸면 화면이 먼저 배포된다. 예전 서버와도 동작하게 만들거나 배포 순서를 알려 준다.
- 커밋 메시지는 한국어, 앞에 `feat:` `fix:` `refactor:` `docs:` `ci:` `chore:`
