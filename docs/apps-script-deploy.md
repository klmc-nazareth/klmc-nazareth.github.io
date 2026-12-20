# Apps Script 자동 배포 (GitHub Actions)

`backend/`의 서버 코드를 GitHub에서 버튼으로 배포합니다. 화면(`frontend/`)은 `main`에 올리면 자동으로 배포되므로 이 작업이 필요 없습니다.

## 처음 한 번 설정하기

1. **Apps Script API 켜기** — <https://script.google.com/home/usersettings> 에서 사용으로 바꿉니다. Apps Script 프로젝트를 소유한 구글 계정이어야 합니다.
2. **인증 정보 만들기** — Node.js 22 이상이 있는 PC에서 아래를 실행하고 같은 계정으로 로그인합니다.

   ```
   npx @google/clasp@3.4.1 login
   ```

   사용자 폴더에 `.clasprc.json` 파일이 생깁니다. **비밀번호와 같으니 커밋하거나 채팅에 붙여넣지 마세요.**
3. **GitHub 환경 만들기** — 저장소 **Settings → Environments → New environment**, 이름은 `apps-script`.
   - **Required reviewers**: 배포를 승인할 사람
   - **Deployment branches and tags**: Selected branches → `main` 만
4. **시크릿 넣기** — 방금 만든 환경의 **Environment secrets**에 넣습니다. (Repository secrets에 넣으면 위 제한이 적용되지 않습니다.)

   | 이름 | 값 |
   | --- | --- |
   | `CLASPRC_JSON` | `.clasprc.json` 파일 내용 전체 |
   | `APPS_SCRIPT_ID` | Apps Script 편집기 **프로젝트 설정 → 스크립트 ID** |

### 웹앱 설정

Apps Script 편집기 **프로젝트 설정**에서 `appsscript.json` 표시를 켜고, 파일에 아래 항목이 있는지 확인합니다. 없으면 워크플로가 배포하지 않고 멈춥니다. (없는 채로 배포하면 `/exec` 주소가 열리지 않습니다.)

```json
"webapp": {
  "executeAs": "USER_DEPLOYING",
  "access": "ANYONE_ANONYMOUS"
}
```

## 배포하기

**Actions → Apps Script 배포 → Run workflow** (브랜치는 `main`)

1. `check`로 실행해 어떤 파일이 바뀌는지 봅니다. 아무것도 바꾸지 않습니다.
2. 예상과 맞으면 `deploy`로 실행합니다. `/exec` 주소는 그대로이고 새 버전만 만들어집니다.

- 저장소에 없는 HTML(`PhotoUpload` 등)과 `appsscript.json`은 온라인 것을 그대로 둡니다.
- Apps Script 편집기에서 직접 고친 코드는 `backend/` 내용으로 덮어써집니다. 급하게 편집기에서 고쳤다면 `backend/`에도 반영하세요.
- 저장소에 없는 `.gs`가 온라인에 있으면 멈춥니다. 지워도 되는 파일이면 `remove_files`에 이름을 적습니다.
- **`Code.gs`를 나눈 뒤 첫 배포**: 온라인에 예전 `Code.gs`가 남아 있으므로 `check`와 `deploy` 모두 `remove_files`에 `Code.gs`를 적습니다. 그다음 배포부터는 비워 둡니다.
- 배포 뒤 `?action=ping`에 응답하지 않으면 웹앱을 이전 버전으로 되돌립니다. 이때 편집기의 코드는 새 코드로 남고, 시트 메뉴도 새 코드로 동작합니다. 응답 확인은 서버가 켜지는지만 보므로, 배포 뒤 로그인은 직접 한 번 확인하세요.

## 인증 오류가 날 때

로그인이 만료되었거나 취소된 것입니다. 2번을 다시 하고 `CLASPRC_JSON`을 새 내용으로 바꿉니다. 더 쓰지 않을 때는 <https://myaccount.google.com/connections> 에서 clasp 연결을 끊습니다.
