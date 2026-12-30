#!/usr/bin/env bash
set -euo pipefail

here=$(cd -- "$(dirname -- "$0")" && pwd)
dist=$(realpath "${1:?pass the dist directory}")
scratch=$(mktemp -d)
container=
failed=1
cleanup() {
  if [[ -n $container ]]; then
    if (( failed )); then docker logs "$container" >&2 || true; fi
    docker rm -f "$container" >/dev/null || true
  fi
  rm -rf -- "$scratch"
}
trap cleanup EXIT

mkdir "$scratch/defaults"
printf '%s\n' '{"apps":[]}' > "$scratch/defaults/defaults.json"
docker pull nginx:alpine
pinned=$(docker image inspect nginx:alpine --format '{{index .RepoDigests 0}}')
CLOUDOS_HOST=desk.example SERVER_NODE=example-node KEDA_NAMESPACE=keda \
  DIST_DIR="$dist" DEFAULTS_FILE="$scratch/defaults/defaults.json" \
  NGINX_ALPINE_DIGEST="${pinned##*@}" OUTPUT_DIR="$scratch/rendered" \
  "$here/build-configmap.sh"

docker run --rm \
  --user 101:101 --read-only --cap-drop=ALL --security-opt no-new-privileges \
  --tmpfs /tmp:uid=101,gid=101,mode=0700 \
  --mount "type=bind,src=$here/nginx.conf,dst=/etc/nginx/nginx.conf,readonly" \
  --mount "type=bind,src=$scratch/defaults,dst=/etc/nginx/defaults,readonly" \
  --entrypoint nginx nginx:alpine -t -c /etc/nginx/nginx.conf >/dev/null
container=$(docker run -d \
  --user 101:101 --read-only --cap-drop=ALL --security-opt no-new-privileges \
  --tmpfs /tmp:uid=101,gid=101,mode=0700 --publish 127.0.0.1::8080 \
  --mount "type=bind,src=$dist,dst=/usr/share/nginx/html,readonly" \
  --mount "type=bind,src=$here/nginx.conf,dst=/etc/nginx/nginx.conf,readonly" \
  --mount "type=bind,src=$scratch/defaults,dst=/etc/nginx/defaults,readonly" \
  --entrypoint nginx nginx:alpine -g 'daemon off;')
url="http://$(docker port "$container" 8080/tcp)"
if ! curl -fsS --max-time 3 --retry 10 --retry-delay 1 --retry-connrefused --retry-all-errors "$url/" -o "$scratch/body"; then
  docker logs "$container"
  exit 1
fi
cmp "$dist/index.html" "$scratch/body"

check_mime() {
  local asset mime actual
  asset=$(find "$dist" -name "*.$1" -type f -print -quit)
  mime=$2
  [[ -n $asset ]]
  actual=$(curl -fsS -o /dev/null -w '%{content_type}' "$url/${asset#"$dist"/}")
  printf '%s: %s\n' "$1" "$actual"
  [[ ${actual%%;*} == "$mime" ]]
}

check_mime js text/javascript
check_mime css text/css
check_mime svg image/svg+xml
curl -fsS "$url/desk/nested/route" -o "$scratch/body"
cmp "$dist/index.html" "$scratch/body"
curl -fsS "$url/terminal.html" -o "$scratch/body"
cmp "$dist/terminal.html" "$scratch/body"
curl -fsS -D "$scratch/headers" "$url/defaults.json" -o "$scratch/body"
cmp "$scratch/defaults/defaults.json" "$scratch/body"
grep -iE '^cache-control: *no-store([[:space:]]|$)' "$scratch/headers"
echo 'Nested route, terminal.html and uncached defaults.json are served correctly.'

DESKTOP_URL="$url/" node tests/webkit-screenshots.mjs
failed=0
