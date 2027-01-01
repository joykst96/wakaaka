#!/usr/bin/env bash
# 테스트 서버에 태그 CSV를 보내고 가져온다 (DESIGN 12절, 사용자 결정 2026-11-04: CSV는 저장소에 넣지 않는다).
#   deploy/test-tags.sh            test-up.sh로 한 번 띄운 뒤에 쓴다. test-reset.sh도 끝에서 부른다.
# 1) 이 PC의 CSV를 ~/docker/wakaaka-test/data/danbooru-tags.csv로 보낸다. 같은 해시가 이미 있으면 건너뛴다.
#    compose가 data/를 app 컨테이너의 /data에 읽기 전용으로 붙인다.
#    원본 파일 이름과 상관없이 서버에서는 늘 data/danbooru-tags.csv다(prod-defaults.sh도 이 이름을 읽는다). 형식은 가져오기가 헤더로 가린다.
#    영어 설명 CSV(WAKAAKA_TAGS_EN_CSV)가 정해져 있으면 data/danbooru-tags-en.csv로 같이 보낸다.
# 2) 컨테이너 안에서 import-tags.ts를 돌린다. 두 파일이 마지막 가져오기와 같으면 건너뛴다.
#    영어 설명은 서버에 danbooru-tags-en.csv가 있으면 넣는다. 변수를 안 정했다고 이미 들어간 영어 설명이 빠지지 않게 하려는 것이다(빼려면 그 파일을 지운다).
# 환경 변수: WAKAAKA_TAGS_CSV(태그 CSV 경로, 읽기만 한다), WAKAAKA_TAGS_EN_CSV(영어 설명 CSV 경로, 없어도 된다), 나머지는 test-up.sh와 같다.
set -euo pipefail
# 서버 주소 같은 개인 설정은 deploy/local.env(저장소에 넣지 않음, 예시는 local.env.example). 이미 정한 환경 변수가 우선한다
if [ -f "$(dirname "$0")/local.env" ]; then . "$(dirname "$0")/local.env"; fi

HOST="${WAKAAKA_TEST_SSH:?WAKAAKA_TEST_SSH (ssh host or "local") is not set; see deploy/local.env.example}"
DIR="${WAKAAKA_TEST_DIR:-~/docker/wakaaka-test}"
PROJECT="${WAKAAKA_TEST_PROJECT:-wakaaka-test}"
CSV="${WAKAAKA_TAGS_CSV:?WAKAAKA_TAGS_CSV (path to danbooru-tags.csv) is not set; see deploy/local.env.example}"
EN_CSV="${WAKAAKA_TAGS_EN_CSV:-}"

[ -f "$CSV" ] || { echo "tag CSV not found: $CSV" >&2; exit 1; }
[ -z "$EN_CSV" ] || [ -f "$EN_CSV" ] || { echo "English tag CSV not found: $EN_CSV" >&2; exit 1; }

run() {
  if [ "$HOST" = local ]; then bash -c "$1"; else ssh "$HOST" "bash -c $(printf '%q' "$1")"; fi
}

# send <이 PC의 CSV> <서버 data/의 이름>
send() {
  local sum have remote
  sum=$(sha256sum "$1" | cut -d' ' -f1)
  have=$(run "cd $DIR && mkdir -p data && { sha256sum data/$2 2>/dev/null || true; } | cut -d' ' -f1")
  if [ "$have" = "$sum" ]; then
    echo "$2 already on server (sha256 ${sum:0:12})"
    return
  fi
  echo "sending $2 (sha256 ${sum:0:12}, $(wc -c < "$1") bytes)"
  # 임시 파일에 다 받은 뒤 바꾼다(중간에 끊겨도 반쪽 파일이 남지 않게)
  remote="set -euo pipefail; cd $DIR/data; cat > $2.tmp; echo \"$sum  $2.tmp\" | sha256sum -c --quiet; chmod 644 $2.tmp; mv $2.tmp $2"
  run "$remote" < "$1"
}

send "$CSV" danbooru-tags.csv
if [ -n "$EN_CSV" ]; then send "$EN_CSV" danbooru-tags-en.csv; fi

run "cd $DIR && en=; if [ -f data/danbooru-tags-en.csv ]; then en=/data/danbooru-tags-en.csv; fi; docker compose -p $PROJECT exec -T app node apps/api/src/import-tags.ts /data/danbooru-tags.csv \$en"
