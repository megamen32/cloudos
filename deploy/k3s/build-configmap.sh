#!/usr/bin/env bash
set -euo pipefail
umask 077

exec python3 - "$(dirname "$0")" <<'PY'
import base64
import gzip
import hashlib
import io
import json
import os
from pathlib import Path
import re
import sys
import tarfile
import tempfile
from urllib.parse import urlsplit


def required(name):
    value = os.environ.get(name)
    if not value:
        raise SystemExit(f"{name} is required")
    return value


def dns_name(value, maximum=253):
    return len(value) <= maximum and all(
        re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", label)
        for label in value.split(".")
    )


def https_address(value, field):
    if isinstance(value, str) and not re.search(r"[\\\s\x00-\x20\x7f]", value):
        try:
            url = urlsplit(value)
            if (url.scheme == "https" and url.hostname and url.username is None
                    and url.password is None and url.port != 0):
                return
        except ValueError:
            pass
    raise SystemExit(f"{field} must be an absolute HTTPS URL without credentials")


def validate_defaults(text):
    try:
        defaults = json.loads(text)
    except ValueError:
        raise SystemExit("DEFAULTS_FILE must contain valid JSON") from None
    if not isinstance(defaults, dict):
        raise SystemExit("DEFAULTS_FILE must contain a JSON object")
    for key in ("hub", "browser", "assistant"):
        if key in defaults and defaults[key] != "":
            https_address(defaults[key], key)
    apps = defaults.get("apps", [])
    if not isinstance(apps, list):
        raise SystemExit("apps must be an array")
    for i, app in enumerate(apps):
        if not isinstance(app, dict) or not isinstance(app.get("title"), str) or not app["title"].strip():
            raise SystemExit(f"apps[{i}].title must be non-empty text")
        https_address(app.get("url"), f"apps[{i}].url")
        if app.get("icon") is not None:
            https_address(app["icon"], f"apps[{i}].icon")


def archive_site(dist):
    def normalize(member):
        if not (member.isfile() or member.isdir()):
            raise SystemExit("DIST_DIR must only contain regular files and directories")
        member.mtime = member.uid = member.gid = 0
        member.uname = member.gname = ""
        member.mode = 0o755 if member.isdir() else 0o644
        return member

    output = io.BytesIO()
    with gzip.GzipFile(fileobj=output, mode="wb", mtime=0) as compressed:
        with tarfile.open(fileobj=compressed, mode="w") as archive:
            for path in sorted(dist.iterdir()):
                archive.add(path, arcname=path.name, filter=normalize)
    return output.getvalue()


def configmap(name, field, key, value):
    document = json.dumps({
        "apiVersion": "v1",
        "kind": "ConfigMap",
        "metadata": {"name": name, "namespace": "cloudos"},
        field: {key: value},
    }, ensure_ascii=False, separators=(",", ":"))
    if len(document.encode("utf-8")) > 1024 * 1024:
        raise SystemExit(f"{name} exceeds 1 MiB serialized (including base64 and metadata)")
    return document


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def main():
    directory = Path(sys.argv[1])
    host = required("CLOUDOS_HOST")
    node = required("SERVER_NODE")
    namespace = required("KEDA_NAMESPACE")
    digest = required("NGINX_ALPINE_DIGEST")
    dist = Path(required("DIST_DIR"))
    output = Path(required("OUTPUT_DIR"))
    if not dns_name(host):
        raise SystemExit("CLOUDOS_HOST must be a DNS hostname")
    if not dns_name(node, 63):
        raise SystemExit("SERVER_NODE must be a Kubernetes hostname label value")
    if not dns_name(namespace, 63) or "." in namespace:
        raise SystemExit("KEDA_NAMESPACE must be a Kubernetes namespace")
    if not re.fullmatch(r"sha256:[0-9a-f]{64}", digest):
        raise SystemExit("NGINX_ALPINE_DIGEST must be a SHA-256 image digest")
    if not (dist / "index.html").is_file() or not (dist / "terminal.html").is_file():
        raise SystemExit("DIST_DIR must contain index.html and terminal.html")
    if output.resolve().is_relative_to(dist.resolve()):
        raise SystemExit("OUTPUT_DIR must be outside DIST_DIR")

    defaults_bytes = Path(required("DEFAULTS_FILE")).read_bytes()
    defaults = defaults_bytes.decode("utf-8")
    validate_defaults(defaults)
    config = (directory / "nginx.conf").read_text(encoding="utf-8")
    site = archive_site(dist)
    maps = [
        configmap("cloudos-site", "binaryData", "site.tar.gz", base64.b64encode(site).decode("ascii")),
        configmap("cloudos-defaults", "data", "defaults.json", defaults),
        configmap("cloudos-nginx", "data", "nginx.conf", config),
    ]
    values = {
        "__CLOUDOS_HOST__": host,
        "__SERVER_NODE__": node,
        "__KEDA_NAMESPACE__": namespace,
        "__NGINX_IMAGE__": f"docker.io/library/nginx:alpine@{digest}",
        "__SCALER_ADDRESS__": f"keda-add-ons-http-external-scaler.{namespace}:9090",
        "__SITE_HASH__": sha256(site),
        "__DEFAULTS_HASH__": sha256(defaults_bytes),
        "__NGINX_HASH__": sha256(config.encode("utf-8")),
    }
    manifest = (directory / "deployment.yaml").read_text(encoding="utf-8")
    namespace_document, workloads = manifest.split("\n---\n", 1)
    workloads = re.sub(r"__[A-Z_]+__", lambda m: json.dumps(values[m[0]]), workloads)
    rendered = "\n---\n".join([namespace_document, *maps, workloads])

    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output) as temp:
        path = Path(temp) / "apply.yaml"
        path.write_text(rendered, encoding="utf-8")
        path.replace(output / "apply.yaml")
    print("Ready: apply.yaml")


if __name__ == "__main__":
    try:
        main()
    except (OSError, UnicodeError) as error:
        raise SystemExit(f"Cannot render apply.yaml: {type(error).__name__}") from None
PY
