# Static Cloud OS deployment to K3s

The desktop is served from `/` at its own host. It talks directly to the separate
BezHands host configured in `defaults.json`; there is no proxy between them.
Keep the actual hosts, node name and image digest out of git. Ask the coordinator
to supply `CLOUDOS_HOST`, `BEZHANDS_URL`, `DOMBROWSER_URL`, `SERVER_NODE`, and
`NGINX_ALPINE_DIGEST` privately from the rollout notes and the k3s lead's letter.

## Build and update

1. Download the successful GitHub Actions `dist` artifact for the intended commit
   and unpack it outside the repository. Confirm it contains `index.html`.
2. Run `deploy/k3s/build-configmap.sh` with those private environment variables,
   `DIST_DIR` pointing at the artifact and `OUTPUT_DIR` at a private temporary
   directory. It rejects archives >= 1 MB and requires a full SHA-256 digest.
3. Review the rendered file privately: Deployment is pinned to one node, 0–1
   replicas, ConfigMap static bundle, separate uncached defaults ConfigMap,
   pinned nginx image, non-root/read-only container and 64 MiB limit. Do not
   commit the rendered output.
4. Apply the generated `apply.yaml` through the coordinator after agreement.
   The script only renders; it does not contact or modify a cluster.
5. For updates repeat with the new GitHub artifact, then apply the output. The
   Deployment's bundle ConfigMap reference needs a rollout when replaced. Keep
   the previous artifact and rendered manifests privately for rollback.
6. Readiness test from the public host and verify `/`, a nested route and
   `/defaults.json` (response must include `Cache-Control: no-store`). Verify
   login and MCP operations against the separate BezHands origin in a browser.
   Do not add `MCP-Protocol-Version` or `Mcp-Session-Id`: the validated CORS
   preflight allows `authorization` and `content-type`, not these headers.

## Rollback and cleanup

Rebuild/apply the last known-good artifact and its matching defaults, then verify
the same routes and browser operations. To remove the deployment entirely,
delete the Ingress first, then delete the `cloudos` namespace. This removes its
Deployment, Service, ConfigMaps, route and scaler; do not delete shared KEDA
components. Nothing here requests an in-cluster rollout or node changes by this
task author.

## First-request measurement

After an agreed staging rollout, record browser navigation timing for repeated
first requests after confirmed scale-to-zero. Measure from navigation start to
the first usable desktop paint; separately record request-to-ready time from
the interceptor if available. Report samples and median/max. Target is <=3 s;
no waiting page is implemented. No cluster credentials or staging endpoint were
available for this item, so no live scale-from-zero measurement is claimed.
