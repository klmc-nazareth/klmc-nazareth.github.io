# 공동 작업 가이드

광림교회 나사렛성가대 수첩(`klmc-nazareth.github.io`)을 함께 고칠 때 지키는 규칙입니다. 구조와 기능 설명은 [README.md](README.md)에 있습니다.

## 어디를 고치나

| 무엇을 | 어디서 | 어떻게 반영되나 |
| --- | --- | --- |
| 화면 | `frontend/` | `main`에 올리면 GitHub Pages에 자동 배포 (1~2분) |
| 서버 | `backend/` | `main`에 올린 뒤 [버튼으로 배포](docs/apps-script-deploy.md) |
| 단원 명단·찬양·공지 등 데이터 | 구글 스프레드시트 | 저장하면 웹앱 새로고침에 바로 반영 |

## 작업 순서

### 화면·문서만 바꿀 때

1. `main` 최신화: `git switch main && git pull`
2. 고치고 모바일 크기(390×844)에서 확인
3. `main`에 커밋·push — GitHub Pages에 자동 반영 (1~2분)

- 대상: `frontend/`, `README.md`, `docs/` 등 (`backend/` 제외)
- CSS·JS를 고쳤으면 `frontend/index.html`의 `?v=` 값(전부)과 `frontend/sw.js`의 `ASSET_VERSION`을 같은 새 값으로 올립니다.
- 초기 단계라 바로 `main`에 push합니다.

### 백엔드(`backend/`)를 바꿀 때

1. `main` 최신화 후 브랜치: `git switch -c feat/내용`
2. 고치고 확인 — 화면(`frontend/`)도 함께 고친다면 같은 브랜치에 넣습니다
3. push 후 **PR**을 만듭니다
4. PR에 `backend/` 파일이 들어 있으면 GitHub(CODEOWNERS)이 `@viaSSH`에게 자동으로 리뷰를 요청합니다
5. 승수님이 확인 → 머지 → **Actions → Apps Script 배포**에서 `check`로 비교한 뒤 `deploy`로 배포 ([안내](docs/apps-script-deploy.md))

- 화면 수정은 `frontend/`만 고치면 됩니다. `backend/Index.html`은 `/exec` 직접 접속 시 GitHub Pages로 보내는 가벼운 리다이렉트 페이지라 화면을 고쳐도 동기화할 필요가 없고 Apps Script 재배포도 필요 없습니다.

- 커밋 메시지 앞에 `feat:` `fix:` `docs:` 같은 꼬리표를 붙입니다.

## Apps Script 변경 알림

- **CODEOWNERS** (`.github/CODEOWNERS`) — `/backend/`를 `@viaSSH`의 코드로 지정했습니다. PR이 `backend/` 파일(`.gs`·`Index.html`)을 바꾸면 GitHub이 자동으로 `@viaSSH`에게 **리뷰를 요청**하고, GitHub 알림(메일·모바일 푸시)으로 와요. (초안(draft) PR은 ready로 바꿀 때 요청됩니다)
- **GitHub Action** (`.github/workflows/apps-script-notify.yml`) — 저장소에 추가되면 PR에 `@viaSSH` 멘션 댓글(바뀐 파일 목록·반영 안내)도 자동으로 답니다. 지금은 GitHub App에 `workflows` 권한이 없어 GitHub 웹에서 직접 추가해야 해요.

## 꼭 지킬 것

- **개인정보는 절대 커밋하지 않습니다.** 이 저장소는 Public 입니다. 단원 이름·전화번호·주소·생년월일·사진은 구글 시트에만 둡니다.
- **화면 원본은 `frontend/`입니다.** `main`의 이 폴더가 그대로 GitHub Pages에 올라가므로 여기만 고치면 됩니다. 파일별 역할과 로드 순서는 `README.md`의 「프론트엔드 파일 구성」을 봐 주세요. `backend/Index.html`(Apps Script `Index.html`)은 `/exec` 접속 시 `https://klmc-nazareth.github.io/`로 안내·이동하는 리다이렉트 페이지라 동기화하거나 Apps Script를 다시 배포할 필요가 없습니다.
- 화면 설정값(브랜드·주소·관리자 그룹)은 `frontend/scripts/config.js` 최상단 `APP_CONFIG` 한 곳에서, 서버 설정값(시트 ID·`ADDRESS_MODE` 등)은 `backend/00_config.gs` 위쪽 `CONFIG_DEFAULTS`(Apps Script 스크립트 속성이 있으면 우선)에서 바꿉니다. `<head>`의 정적 `<title>`·OG 메타태그는 카카오톡 크롤러용이라 그대로 둡니다.
- 서버 코드는 `backend/`의 `.gs` 파일들이 원본입니다(파일별 역할은 `README.md`의 「백엔드 파일 구성」). Apps Script 편집기에서 직접 고치지 마세요. 다음 배포 때 `backend/` 내용으로 덮어써집니다.
- 시트는 저장하자마자 웹앱에 반영됩니다. 열 이름이나 탭 구조를 바꿀 때는 `README.md`와 `backend/` 코드도 함께 맞춥니다.

## 배포

- **화면**: `main`에 `frontend/` 변경을 올리면 **화면 배포** 워크플로가 GitHub Pages에 자동 배포 (Apps Script 재배포 불필요)
- **서버**: **Actions → Apps Script 배포 → Run workflow**에서 `check` 확인 후 `deploy` ([안내](docs/apps-script-deploy.md))
- **`backend/Index.html`(리다이렉트 페이지)**: 서버를 배포할 때 함께 올라갑니다. 화면을 고칠 때는 건드리지 않습니다.
