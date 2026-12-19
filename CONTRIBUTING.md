# 공동 작업 가이드

광림교회 나사렛성가대 수첩(`klmc-nazareth.github.io`)을 함께 고칠 때 지키는 규칙입니다. 구조와 기능 설명은 [README.md](README.md)에 있습니다.

## 어디를 고치나

| 무엇을 | 어디서 | 어떻게 반영되나 |
| --- | --- | --- |
| 화면·서버 코드 | GitHub 저장소 | `main`에 머지되면 GitHub Pages가 자동으로 빌드 (1~2분) |
| 단원 명단·찬양·공지 등 데이터 | 구글 스프레드시트 | 저장하면 웹앱 새로고침에 바로 반영 |
| 서버 코드가 실제로 도는 곳 | Apps Script 프로젝트(`광림스크립트`) | `source/Code.gs`·`source/Index.html`을 붙여넣고 새 버전 배포 |

## 작업 순서

1. `main` 최신화: `git switch main && git pull`
2. 브랜치 만들기: `git switch -c feat/worship-filter` (예: `feat/…`, `fix/…`, `docs/…`)
3. 고치고 모바일 크기(390×844)에서 확인
4. PR 만들기 → 리뷰 후 머지
5. 머지되면 GitHub Pages에 자동 반영. 서버 코드(`source/`)를 바꿨다면 Apps Script에도 배포

- `main`에는 직접 push하지 말고 PR로 합칩니다.
- 커밋 메시지 앞에 `feat:` `fix:` `docs:` 같은 꼬리표를 붙입니다.

## 꼭 지킬 것

- **개인정보는 절대 커밋하지 않습니다.** 이 저장소는 Public 입니다. 단원 이름·전화번호·주소·생년월일·사진은 구글 시트에만 둡니다.
- 화면을 고치면 `index.html`(GitHub Pages용)과 `source/Index.html`(Apps Script용)을 **같은 내용으로** 맞춥니다. 두 파일을 통째로 덮어쓰지 말고 바뀐 부분만 똑같이 고칩니다. (PWA 설치 안내 등 일부 차이가 있습니다)
- 서버 코드는 `source/Code.gs`가 원본입니다. Apps Script 편집기에 붙여넣은 내용도 같은 상태로 맞추고 **배포 관리 → 새 버전 → 배포**를 눌러야 실제로 반영됩니다.
- 시트는 저장하자마자 웹앱에 반영됩니다. 열 이름이나 탭 구조를 바꿀 때는 `README.md`와 `Code.gs`도 함께 맞춥니다.

## 배포

- **화면**: `main`에 머지 → GitHub Pages 자동 배포
- **서버**: Apps Script(광림스크립트) 편집기에서 `Code.gs`·`Index.html`을 최신 내용으로 붙여넣기 → 배포 관리 → 기존 배포 수정 → 새 버전 → 배포
