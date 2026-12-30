#!/usr/bin/env bash
set -euo pipefail
: "${CLOUDOS_HOST:?required}"
: "${BEZHANDS_URL:?required}"
: "${DOMBROWSER_URL:?required}"
: "${SERVER_NODE:?required}"
: "${NGINX_ALPINE_DIGEST:?required}"
: "${DIST_DIR:?required}"
: "${OUTPUT_DIR:?required}"
case "$NGINX_ALPINE_DIGEST" in sha256:????????????????????????????????????????????????????????????????) ;; *) echo "invalid SHA-256 digest" >&2; exit 2;; esac
test -f "$DIST_DIR/index.html" || { echo "DIST_DIR lacks index.html" >&2; exit 2; }
case "$CLOUDOS_HOST" in *[/:]*) echo "CLOUDOS_HOST must be a hostname" >&2; exit 2;; esac
case "$BEZHANDS_URL:$DOMBROWSER_URL" in https://*) ;; *) echo "service URLs must use HTTPS" >&2; exit 2;; esac
mkdir -p "$OUTPUT_DIR"
archive="$OUTPUT_DIR/site.tar.gz"
tar -C "$DIST_DIR" -czf "$archive" .
bytes=$(wc -c < "$archive")
test "$bytes" -lt 1000000 || { echo "compressed artifact exceeds ConfigMap limit" >&2; exit 2; }
kubectl create configmap cloudos-site -n cloudos --from-file=site.tar.gz="$archive" --dry-run=client -o yaml > "$OUTPUT_DIR/site-configmap.yaml"
export TEMPLATE="$(dirname "$0")/deployment.yaml" RENDERED="$OUTPUT_DIR/deployment.yaml"
python3 <<'PY'
import os
from pathlib import Path
src = Path(os.environ["TEMPLATE"]).read_text()
values = {
    "__CLOUDOS_HOST__": os.environ["CLOUDOS_HOST"],
    "__BEZHANDS_URL__": os.environ["BEZHANDS_URL"].rstrip("/"),
    "__DOMBROWSER_URL__": os.environ["DOMBROWSER_URL"].rstrip("/"),
    "__SERVER_NODE__": os.environ["SERVER_NODE"],
    "__NGINX_ALPINE_DIGEST_FROM_K3S_LETTER__": os.environ["NGINX_ALPINE_DIGEST"],
}
for marker, value in values.items():
    if any(c in value for c in "\n\r|"):
        raise SystemExit("invalid deployment value")
    src = src.replace(marker, value)
Path(os.environ["RENDERED"]).write_text(src)
PY
cat "$OUTPUT_DIR/site-configmap.yaml" "$OUTPUT_DIR/deployment.yaml" > "$OUTPUT_DIR/apply.yaml"
printf "Ready: %s (%s compressed bytes)\\n" "$OUTPUT_DIR/apply.yaml" "$bytes"
