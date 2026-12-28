#!/usr/bin/env bash
# 앱 이미지를 빈 Postgres와 함께 띄워 /health와 웹 첫 화면을 확인하고 지운다 (CI의 image 작업, DESIGN 10절 "CI").
#   deploy/ci-smoke.sh <이미지>
# 포트를 열지 않고 컨테이너 안에서 묻는다. 이름에 PID를 붙여 다른 컨테이너와 겹치지 않는다.
set -euo pipefail
export MSYS_NO_PATHCONV=1 # Git Bash가 컨테이너 안 경로를 Windows 경로로 바꾸지 않게
image="${1:?usage: ci-smoke.sh <image>}"
name="wakaaka-smoke-$$"

cleanup() {
  docker rm -f "$name-app" "$name-pg" > /dev/null 2>&1 || true
  docker network rm "$name" > /dev/null 2>&1 || true
}
trap cleanup EXIT

wait_for() { # <설명> <명령...>: 1초 간격으로 30번
  local what="$1" i; shift
  for i in $(seq 30); do "$@" > /dev/null 2>&1 && return 0; sleep 1; done
  echo "$what did not become ready" >&2
  docker logs --tail 50 "$name-app" >&2 || true
  return 1
}

docker network create "$name" > /dev/null
docker run -d --name "$name-pg" --network "$name" --tmpfs /var/lib/postgresql/data \
  -e POSTGRES_USER=wakaaka -e POSTGRES_PASSWORD=wakaaka -e POSTGRES_DB=wakaaka postgres:17.11-alpine > /dev/null
# 첫 초기화 때 임시 서버가 잠깐 떴다 내려간다. 임시 서버는 TCP를 열지 않으므로 -h로 묻는다
wait_for postgres docker exec "$name-pg" pg_isready -h 127.0.0.1 -U wakaaka -d wakaaka
docker run -d --name "$name-app" --network "$name" \
  -e DATABASE_URL="postgres://wakaaka:wakaaka@$name-pg:5432/wakaaka" "$image" > /dev/null
wait_for app docker exec "$name-app" wget -qO- http://127.0.0.1:3000/health
docker exec "$name-app" wget -qO- http://127.0.0.1:3000/ | grep -q '<div id="root"' || { echo "web page is not served" >&2; exit 1; }
echo "ok: $image serves /health and the web page"
