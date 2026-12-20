#!/usr/bin/env bash
# source/ 의 .gs·.html 을 Apps Script 프로젝트에 올리고 기존 웹앱 배포를 새 버전으로 갱신합니다.
#
# clasp push 는 온라인 프로젝트 전체를 교체하므로, 먼저 현재 프로젝트를 내려받고 그 위에
# source/ 를 덮어씁니다. 저장소에 없는 HTML(PhotoUpload 등)과 appsscript.json 은 그대로 남습니다.
#
# 로그는 공개됩니다. 온라인 코드의 내용은 출력하지 말고 파일 이름과 줄 수만 출력하세요.
set -euo pipefail

MODE="${MODE:-check}"
REMOVE_FILES="${REMOVE_FILES:-}"
REPO="$PWD"
WORK="$(mktemp -d)"
AUTH="$WORK/clasprc.json"
trap 'rm -rf "$WORK"' EXIT

fail() { echo "::error::$*"; exit 1; }
say()  { echo "$*"; if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then echo "$*" >> "$GITHUB_STEP_SUMMARY"; fi; }

# ── 1. 설정 확인 ─────────────────────────────────────────────
[ "$MODE" = check ] || [ "$MODE" = deploy ] || fail "알 수 없는 mode 입니다: $MODE"
[ -n "${CLASPRC_JSON:-}" ] || fail "CLASPRC_JSON 시크릿이 없습니다. docs/apps-script-deploy.md 를 봐 주세요."
[[ "${SCRIPT_ID:-}" =~ ^[A-Za-z0-9_-]+$ ]] || fail "APPS_SCRIPT_ID 시크릿이 없거나 형식이 다릅니다."

# 배포 ID 는 화면이 실제로 부르는 APP_CONFIG.apiExecUrl 에서 읽습니다.
fronts=(index.html)
if [ -f scripts/config.js ]; then fronts+=(scripts/config.js); fi
ids="$(grep -hoE 'https://script\.google\.com/macros/s/[A-Za-z0-9_-]+/exec' "${fronts[@]}" | sort -u || true)"
[ "$(printf '%s' "$ids" | grep -c .)" = 1 ] || fail "apiExecUrl 을 하나로 정할 수 없습니다."
EXEC_URL="$ids"
DEPLOYMENT_ID="$(printf '%s' "$ids" | sed -E 's#.*/s/([^/]+)/exec#\1#')"

( umask 077; printf '%s' "$CLASPRC_JSON" > "$AUTH" )
unset CLASPRC_JSON

new_project() {
  mkdir -p "$1/src"
  printf '{"scriptId":"%s","rootDir":"src","scriptExtensions":[".gs"],"htmlExtensions":[".html"]}\n' "$SCRIPT_ID" > "$1/.clasp.json"
}
run_clasp() { ( cd "$1"; shift; clasp --auth "$AUTH" "$@" ); }

# ── 2. 현재 온라인 프로젝트 내려받기 ──────────────────────────
new_project "$WORK/remote"
run_clasp "$WORK/remote" pull > /dev/null
[ -f "$WORK/remote/src/appsscript.json" ] || fail "온라인 프로젝트를 내려받지 못했습니다."

# 매니페스트에 웹앱 설정이 없으면 배포 갱신 뒤 /exec 주소가 열리지 않습니다.
manifest="$(tr -d '[:space:]' < "$WORK/remote/src/appsscript.json")"
[[ "$manifest" == *'"executeAs":"USER_DEPLOYING"'* && "$manifest" == *'"access":"ANYONE_ANONYMOUS"'* ]] ||
  fail "appsscript.json 에 웹앱 설정(executeAs: USER_DEPLOYING, access: ANYONE_ANONYMOUS)이 없어 멈췄습니다. docs/apps-script-deploy.md 의 '웹앱 설정' 을 봐 주세요."

# ── 3. source/ 를 덮어써 올릴 내용 만들기 ─────────────────────
new_project "$WORK/next"
cp -R "$WORK/remote/src/." "$WORK/next/src/"
read -r -a removes <<< "$REMOVE_FILES"
for f in ${removes[@]+"${removes[@]}"}; do
  [[ "$f" != */* && "$f" == *.gs ]] || fail "지울 파일은 .gs 이름만 적을 수 있습니다: $f"
  [ ! -f "$REPO/source/$f" ] || fail "$f 는 source/ 에 있어 지울 수 없습니다."
  [ -f "$WORK/next/src/$f" ] || fail "온라인 프로젝트에 $f 가 없습니다."
  rm "$WORK/next/src/$f"
done

shopt -s nullglob
sources=("$REPO"/source/*.gs "$REPO"/source/*.html)
shopt -u nullglob
ls "$REPO"/source/*.gs > /dev/null 2>&1 || fail "source/ 에 .gs 파일이 없습니다."
cp "${sources[@]}" "$WORK/next/src/"

# 저장소에 없는 온라인 코드가 남으면 같은 const·함수가 두 번 선언될 수 있어 멈춥니다.
extra=''
while IFS= read -r f; do
  rel="${f#"$WORK/next/src/"}"
  if [ ! -f "$REPO/source/$rel" ]; then extra="$extra $rel"; fi
done < <(find "$WORK/next/src" -type f -name '*.gs' | sort)
[ -z "$extra" ] || fail "저장소에 없는 코드가 온라인에 있습니다:$extra — 필요한 코드면 source/ 에 추가하고, 지워도 되면 remove_files 에 적어 주세요."

# ── 4. 무엇이 바뀌는지 보여 주기 ──────────────────────────────
changed=0
say "### 온라인 프로젝트와 비교"
while IFS= read -r rel; do
  a="$WORK/remote/src/$rel"; b="$WORK/next/src/$rel"
  if [ ! -f "$b" ]; then say "- 삭제: $rel"; changed=1
  elif [ ! -f "$a" ]; then say "- 추가: $rel"; changed=1
  elif diff -q --strip-trailing-cr "$a" "$b" > /dev/null; then say "- 같음: $rel"
  else
    counts="$(diff --strip-trailing-cr "$a" "$b" | awk '/^>/{p++} /^</{m++} END{printf "+%d줄 / -%d줄", p, m}' || true)"
    say "- 변경: $rel ($counts)"; changed=1
  fi
done < <( { (cd "$WORK/remote/src"; find . -type f); (cd "$WORK/next/src"; find . -type f); } | sed 's#^\./##' | sort -u )

deployments="$(run_clasp "$WORK/next" list-deployments --json)"
grep -qF "\"$DEPLOYMENT_ID\"" <<< "$deployments" || fail "이 프로젝트에 화면이 쓰는 웹앱 배포가 없습니다. APPS_SCRIPT_ID 를 확인해 주세요."
previous="$(grep -F -A2 "\"$DEPLOYMENT_ID\"" <<< "$deployments" | sed -nE 's/.*"versionNumber": *([0-9]+).*/\1/p' | head -n 1)"
[ -n "$previous" ] || fail "현재 배포의 버전 번호를 읽지 못했습니다."
say "- 현재 배포 버전: $previous"

if [ "$MODE" = check ]; then say ""; say "비교만 했습니다. 바뀐 것은 없습니다."; exit 0; fi

# ── 5. 올리고, 다시 내려받아 확인 ─────────────────────────────
if [ "$changed" = 1 ]; then
  run_clasp "$WORK/next" push --force > /dev/null
  new_project "$WORK/verify"
  run_clasp "$WORK/verify" pull > /dev/null
  diff -rq --strip-trailing-cr "$WORK/next/src" "$WORK/verify/src" > /dev/null ||
    fail "올린 코드가 온라인과 달라 배포하지 않았습니다. 웹앱은 이전 버전($previous) 그대로입니다."
fi

# ── 6. 같은 주소의 배포를 새 버전으로 갱신하고 응답 확인 ────────
alive() {
  local i
  for i in 1 2 3 4 5; do
    if curl -fsSL --max-time 30 "$EXEC_URL?action=ping" 2> /dev/null | tr -d '[:space:]' | grep -qF '{"ok":true}'; then return 0; fi
    sleep "${PING_WAIT:-5}"
  done
  return 1
}

run_clasp "$WORK/next" update-deployment "$DEPLOYMENT_ID" --description "GitHub ${GITHUB_SHA:0:7}" > /dev/null
if alive; then
  say ""; say "배포했습니다. 웹앱 응답도 정상입니다. (이전 버전: $previous)"
  exit 0
fi

echo "::warning::새 버전이 응답하지 않아 이전 버전($previous)으로 되돌립니다."
run_clasp "$WORK/next" update-deployment "$DEPLOYMENT_ID" --versionNumber "$previous" --description "rollback" > /dev/null
if alive; then fail "새 버전이 응답하지 않아 이전 버전($previous)으로 되돌렸습니다."; fi
fail "이전 버전($previous)으로 되돌렸지만 웹앱이 응답하지 않습니다. Apps Script 편집기에서 바로 확인해 주세요."
