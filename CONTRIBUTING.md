# 공동 작업 가이드

광림교회 나사렛성가대 수첩(`klmc-nazareth.github.io`)을 함께 고칠 때 지키는 규칙입니다. 구조와 기능 설명은 [README.md](README.md)에 있습니다.

## 어디를 고치나

| 무엇을 | 어디서 | 어떻게 반영되나 |
| --- | --- | --- |
| 화면·서버 코드 | GitHub 저장소 | `main`에 머지되면 GitHub Pages가 자동으로 빌드 (1~2분) |
| 단원 명단·찬양·공지 등 데이터 | 구글 스프레드시트 | 저장하면 웹앱 새로고침에 바로 반영 |
| 서버 코드가 실제로 도는 곳 | Apps Script 프로젝트(`광림스크립트`) | `source/Code.gs`를 붙여넣고 새 버전 배포. 화면(`index.html`·`styles/`·`scripts/`)은 GitHub Pages라 Apps Script 재배포 필요 없음 (`source/Index.html`은 `/exec` 접속용 리다이렉트 페이지만) |

## 작업 순서

### 화면·문서만 바꿀 때

1. `main` 최신화: `git switch main && git pull`
2. 고치고 모바일 크기(390×844)에서 확인
3. `main`에 커밋·push — GitHub Pages에 자동 반영 (1~2분)

- 대상: `index.html`, `styles/`, `scripts/`, `assets/`, `manifest.webmanifest`, `sw.js`, `README.md` 등 (`source/` 제외)
- CSS·JS를 고쳤으면 `index.html`의 `?v=` 값(전부)과 `sw.js`의 `ASSET_VERSION`을 같은 새 값으로 올립니다.
- 초기 단계라 바로 `main`에 push합니다.

### 백엔드(`source/Code.gs`)를 바꿀 때

1. `main` 최신화 후 브랜치: `git switch -c feat/내용`
2. 고치고 확인 — 화면(`index.html`·`styles/`·`scripts/`)도 함께 고친다면 같은 브랜치에 넣습니다
3. push 후 **PR**을 만듭니다
4. PR에 `source/` 파일이 들어 있으면 GitHub(CODEOWNERS)이 `@viaSSH`에게 자동으로 리뷰를 요청합니다
5. 승수님이 확인 → 머지 → Apps Script 「광림스크립트」에 `Code.gs`를 붙여넣고 **새 버전**으로 배포

- 화면 수정은 `index.html`·`styles/`·`scripts/`만 고치면 됩니다. `source/Index.html`은 `/exec` 직접 접속 시 GitHub Pages로 보내는 가벼운 리다이렉트 페이지라 화면을 고쳐도 동기화할 필요가 없고 Apps Script 재배포도 필요 없습니다.

- 커밋 메시지 앞에 `feat:` `fix:` `docs:` 같은 꼬리표를 붙입니다.

## Apps Script 변경 알림

- **CODEOWNERS** (`.github/CODEOWNERS`) — `/source/`를 `@viaSSH`의 코드로 지정했습니다. PR이 `source/` 파일(`Code.gs`·`Index.html`)을 바꾸면 GitHub이 자동으로 `@viaSSH`에게 **리뷰를 요청**하고, GitHub 알림(메일·모바일 푸시)으로 와요. (초안(draft) PR은 ready로 바꿀 때 요청됩니다)
- **GitHub Action** (`.github/workflows/apps-script-notify.yml`) — 저장소에 추가되면 PR에 `@viaSSH` 멘션 댓글(바뀐 파일 목록·반영 안내)도 자동으로 답니다. 지금은 GitHub App에 `workflows` 권한이 없어 GitHub 웹에서 직접 추가해야 해요.

## 꼭 지킬 것

- **개인정보는 절대 커밋하지 않습니다.** 이 저장소는 Public 입니다. 단원 이름·전화번호·주소·생년월일·사진은 구글 시트에만 둡니다.
- **화면 원본은 루트 `index.html`과 `styles/`·`scripts/`입니다.** GitHub Pages가 `main`의 파일을 그대로 올리므로 이 파일들만 고치면 됩니다. 파일별 역할과 로드 순서는 `README.md`의 「프론트엔드 파일 구성」을 봐 주세요. `source/Index.html`(Apps Script `Index.html`)은 `/exec` 접속 시 `https://klmc-nazareth.github.io/`로 안내·이동하는 리다이렉트 페이지라 동기화하거나 Apps Script를 다시 배포할 필요가 없습니다.
- 화면 설정값(브랜드·주소·관리자 그룹)은 `scripts/config.js` 최상단 `APP_CONFIG` 한 곳에서, 서버 설정값(시트 ID·`ADDRESS_MODE` 등)은 `source/Code.gs` 위쪽 `CONFIG_DEFAULTS`(Apps Script 스크립트 속성이 있으면 우선)에서 바꿉니다. `<head>`의 정적 `<title>`·OG 메타태그는 카카오톡 크롤러용이라 그대로 둡니다.
- 서버 코드는 `source/Code.gs`가 원본입니다. Apps Script 편집기에 붙여넣은 내용도 같은 상태로 맞추고 **배포 관리 → 새 버전 → 배포**를 눌러야 실제로 반영됩니다.
- 시트는 저장하자마자 웹앱에 반영됩니다. 열 이름이나 탭 구조를 바꿀 때는 `README.md`와 `Code.gs`도 함께 맞춥니다.

## 배포

- **화면**: `main`에 머지 → GitHub Pages 자동 배포 (`index.html`·`styles/`·`scripts/`만 고치면 됨, Apps Script 재배포 불필요)
- **서버**: Apps Script(광림스크립트) 편집기에서 `Code.gs`를 최신 내용으로 붙여넣기 → 배포 관리 → 기존 배포 수정 → 새 버전 → 배포
- **`source/Index.html`(리다이렉트 페이지)**: 처음 설치할 때 한 번 붙여넣으면 되고, 바뀐 게 없으면 다시 배포하지 않습니다.
