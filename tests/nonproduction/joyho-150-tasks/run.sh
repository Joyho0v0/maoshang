#!/usr/bin/env bash
set -euo pipefail
umask 077

if [[ $# -ne 5 ]]; then
  echo 'Usage: run.sh <multica-run-id> <expected-lease-generation> <fe-git-dir> <be-git-dir> <flow-ops-dir>' >&2
  exit 64
fi
run_id=$1 expected_generation=$2 fe_source=$3 be_source=$4 flow_ops=$5
[[ $run_id =~ ^[0-9a-fA-F-]{36}$ && $expected_generation =~ ^[0-9]+$ ]]
script_dir=$(cd -- "$(dirname -- "$0")" && pwd -P)
(
  cd "$script_dir"
  sha256sum -c SHA256SUMS
)
fe_source=$(cd -- "$fe_source" && pwd -P)
be_source=$(cd -- "$be_source" && pwd -P)
flow_ops=$(cd -- "$flow_ops" && pwd -P)
node_root=${TASK_NODE_ROOT:-/home/dongli911/.nvm/versions/node/v22.22.3}
node_root=$(cd -- "$node_root" && pwd -P)
base=/media/dongli911/Software2/ZhuYunhao/nonproduction/joyho-150-tasks
root="$base/attempt-$run_id"
staging="$base/receipts-$run_id"
evidence_out=${TASK_EVIDENCE_OUT:-$script_dir/evidence/runtime-evidence.json}
lease_key=maoshang/joyho-150/f473a97af3d77b6bd39d5a0ae0e6725869a00d83/8830882212f69f5aa646a0c627b7c405d773031e/tasks-http-pg-smoke
lease_exit=0
phase=source-verification
printf 'phase=%s\n' "$phase"

python3 - "$script_dir/candidates.json" "$fe_source" "$be_source" "$node_root" <<'PY'
import json, subprocess, sys
from pathlib import Path
candidates = json.loads(Path(sys.argv[1]).read_text())
for label, source, item in [('frontend', sys.argv[2], candidates['frontend']), ('backend', sys.argv[3], candidates['backend'])]:
    commit = subprocess.check_output(['git','-C',source,'rev-parse','--verify',item['commit']+'^{commit}'], text=True).strip()
    tree = subprocess.check_output(['git','-C',source,'rev-parse','--verify',item['commit']+'^{tree}'], text=True).strip()
    if commit != item['commit'] or tree != item['tree']:
        raise SystemExit(f'{label} exact candidate identity/tree mismatch')
node = Path(sys.argv[4])
if not (node/'bin/node').is_file() or not (node/'bin/npm').is_file():
    raise SystemExit('Pinned Node/npm installation is incomplete')
PY

if [[ -e $root || -L $root || -e $staging || -L $staging || -e $evidence_out ]]; then
  echo 'Refusing to reuse an existing private root, receipt stage or evidence file.' >&2
  exit 73
fi
mkdir -p "$base" "$(dirname -- "$evidence_out")"
mkdir -m 700 "$root" "$staging"
printf '%s\n' "$run_id" > "$root/.task-owner"
printf '%s\n' "$run_id" > "$staging/.task-owner"
chmod 600 "$root/.task-owner" "$staging/.task-owner"
install -d -m 700 "$root/source" "$root/assets" "$root/state" "$root/home" "$root/tmp" "$root/pgfs" "$root/evidence"

cleanup_partial() {
  local rc=$?
  trap - EXIT
  set +e
  if [[ $rc -ne 0 ]]; then
    printf 'private_prepare_failure phase=%s exit=%s\n' "$phase" "$rc" >&2
    for log in "$root"/state/*install.log "$root"/state/*export.log "$root"/state/build-node.log "$root"/state/api-wiring-check.log; do
      if [[ -f $log ]]; then
        printf 'diagnostic_tail=%s\n' "${log##*/}" >&2
        tail -n 14 "$log" >&2
      fi
    done
  fi
  if [[ -f "$root/.task-owner" && $(cat "$root/.task-owner") == "$run_id" ]]; then
    for candidate in be fe; do
      if [[ -f "$root/source/$candidate.flow.json" ]]; then
        python3 "$flow_ops/prepare_workspace.py" --out "$root/source/$candidate" --cleanup >/dev/null 2>&1
      fi
    done
    rm -rf -- "$root"
  fi
  if [[ -f "$staging/.task-owner" && $(cat "$staging/.task-owner") == "$run_id" ]]; then rm -rf -- "$staging"; fi
  exit "$rc"
}
trap cleanup_partial EXIT
trap 'exit 143' INT TERM

phase=export-frontend
printf 'phase=%s\n' "$phase"
python3 "$flow_ops/prepare_workspace.py" --source "$fe_source" \
  --base 18e5dbd64fbe423ead490aaea4286961e95237a0 --out "$root/source/fe" --node-bin "$node_root/bin" \
  > "$root/state/fe-export.log"
phase=export-backend
printf 'phase=%s\n' "$phase"
python3 "$flow_ops/prepare_workspace.py" --source "$be_source" \
  --base 08afe0f956e64588fcfb948f448fba1ffe846021 --out "$root/source/be" --node-bin "$node_root/bin" \
  > "$root/state/be-export.log"
cp "$root/source/fe.flow.json" "$root/evidence/fe-export.json"
cp "$root/source/be.flow.json" "$root/evidence/be-export.json"
phase=verify-input-digests
[[ $(sha256sum "$root/source/be/package-lock.json" | cut -d' ' -f1) == c3272301cf1fbfc17af23b63a15d239e9256aead9a3f202cbf8af5e1b2e1a79c ]]
[[ $(sha256sum "$root/source/fe/package-lock.json" | cut -d' ' -f1) == c3272301cf1fbfc17af23b63a15d239e9256aead9a3f202cbf8af5e1b2e1a79c ]]
[[ $(sha256sum "$root/source/fe/apps/web/package-lock.json" | cut -d' ' -f1) == 67f9b523dadfcfbe6c630dd68ce823b3d93fe9238bb103dac22f9396f0ecfca4 ]]
[[ $(sha256sum "$root/source/be/packages/contracts/openapi/v2/review/2.2.3-review/openapi.yaml" | cut -d' ' -f1) == 5b0a6596af0feabb40f1892bf8259e6f0191e71b84fb7905d42ae93093547419 ]]
[[ $(sha256sum "$script_dir/migrations.sha256" | cut -d' ' -f1) == a9d1c0fa594bfc61bc1d672495b96bde97f06c7c31558fd894321279e868dc45 ]]

cp "$script_dir/candidates.json" "$root/assets/candidates.json"
cp "$script_dir/migrations.sha256" "$root/assets/migrations.sha256"
cp "$script_dir/seed-fixture.sql" "$root/assets/seed-fixture.sql"
cp "$script_dir/lifecycle.sh" "$root/assets/lifecycle.sh"
cp "$script_dir/migration-evidence.mjs" "$root/assets/migration-evidence.mjs"
cp "$script_dir/startup-diagnostics.py" "$root/assets/startup-diagnostics.py"
cp "$flow_ops/prepare_workspace.py" "$root/assets/prepare_workspace.py"
cp "$flow_ops/dependency_preflight.py" "$root/assets/dependency_preflight.py"
python3 - "$script_dir/candidates.json" "$root/assets" <<'PY'
import json, sys
from pathlib import Path
data = json.loads(Path(sys.argv[1]).read_text())
root = Path(sys.argv[2])
(root/'fe-tree.txt').write_text(data['frontend']['tree']+'\n')
(root/'be-tree.txt').write_text(data['backend']['tree']+'\n')
PY
mkdir -p "$root/source/be/tests/nonproduction/joyho-150-tasks" "$root/source/fe/tests/nonproduction/joyho-150-tasks"
cp "$script_dir/api-server.ts" "$root/source/be/tests/nonproduction/joyho-150-tasks/api-server.ts"
cp "$script_dir/api-wiring-check.mjs" "$root/source/be/tests/nonproduction/joyho-150-tasks/api-wiring-check.mjs"
cp "$script_dir/smoke.mjs" "$root/source/be/tests/nonproduction/joyho-150-tasks/smoke.mjs"
cp "$script_dir/vite.qa.config.mjs" "$root/source/fe/tests/nonproduction/joyho-150-tasks/vite.qa.config.mjs"
(
  cd "$script_dir"
  sha256sum api-server.ts api-wiring-check.mjs smoke.mjs vite.qa.config.mjs seed-fixture.sql candidates.json migrations.sha256 lifecycle.sh migration-evidence.mjs startup-diagnostics.py
) > "$root/assets/task-overlay-sha256.txt"
cp "$root/assets/task-overlay-sha256.txt" "$root/evidence/task-overlay-sha256.txt"

phase=copy-verified-npm-cache
printf 'phase=%s\n' "$phase"
mkdir -p "$root/tmp/npm-cache"
cp -a /home/dongli911/.npm/_cacache "$root/tmp/npm-cache/_cacache"
phase=install-backend-offline
printf 'phase=%s\n' "$phase"
python3 "$flow_ops/prepare_workspace.py" --out "$root/source/be" --run \
  /usr/bin/env npm_config_cache="$root/tmp/npm-cache" npm ci --offline --ignore-scripts --no-audit --no-fund \
  > "$root/state/npm-be-install.log" 2>&1
phase=install-frontend-offline
printf 'phase=%s\n' "$phase"
python3 "$flow_ops/prepare_workspace.py" --out "$root/source/fe" --run \
  /usr/bin/env npm_config_cache="$root/tmp/npm-cache" npm ci --prefix apps/web --offline --ignore-scripts --no-audit --no-fund \
  > "$root/state/npm-fe-install.log" 2>&1

phase=compile-backend-and-check-nest-wiring
printf 'phase=%s\n' "$phase"
python3 "$flow_ops/prepare_workspace.py" --out "$root/source/be" --run \
  npm run build:node > "$root/state/build-node.log" 2>&1
python3 "$flow_ops/prepare_workspace.py" --out "$root/source/be" --run \
  /usr/bin/env node tests/nonproduction/joyho-150-tasks/api-wiring-check.mjs \
  > "$root/state/api-wiring-check.log" 2>&1
printf '{"nodeBuild":"npm run build:node exit=0","apiWiring":"Nest init/close exit=0"}\n' \
  > "$root/evidence/node-build.json"

phase=pin-local-postgres-image
printf 'phase=%s\n' "$phase"
image_id=$(docker image inspect --format '{{.Id}}' postgres:16.15)
[[ $image_id =~ ^sha256:[0-9a-f]{64}$ ]]
phase=lease-isolated-runtime
printf 'phase=%s\n' "$phase"
python3 "$flow_ops/execution_lease.py" run \
  --key "$lease_key" --owner "$run_id" --expected-generation "$expected_generation" -- \
  /bin/bash "$script_dir/lifecycle.sh" run "$root" "$node_root" "$run_id" "$staging" "$flow_ops" "$image_id" || lease_exit=$?
python3 "$flow_ops/execution_lease.py" inspect --key "$lease_key" > "$staging/lease.json"

set +e
"$node_root/bin/node" "$script_dir/assemble-evidence.mjs" "$script_dir/candidates.json" "$staging" "$lease_exit" "$evidence_out"
assemble_rc=$?
set -e
[[ $staging == "$base/receipts-$run_id" && -f "$staging/.task-owner" && $(cat "$staging/.task-owner") == "$run_id" ]]
rm -rf -- "$staging"
if [[ ! -e $staging ]]; then
  "$node_root/bin/node" "$script_dir/mark-cleanup.mjs" "$evidence_out" "$root" "$staging"
else
  assemble_rc=1
fi
if [[ $lease_exit -ne 0 || $assemble_rc -ne 0 ]]; then exit 1; fi
trap - EXIT INT TERM
printf 'tasks_runtime_evidence=%s\n' "$evidence_out"
