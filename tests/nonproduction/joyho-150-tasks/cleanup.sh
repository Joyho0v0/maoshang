#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 2 ]]; then
  echo 'Usage: cleanup.sh <multica-run-id> <flow-ops-dir>' >&2
  exit 64
fi
run_id=$1 flow_ops=$2
[[ $run_id =~ ^[0-9a-fA-F-]{36}$ ]]
flow_ops=$(cd -- "$flow_ops" && pwd -P)
base=/media/dongli911/Software2/ZhuYunhao/nonproduction/joyho-150-tasks
root="$base/attempt-$run_id"
staging="$base/receipts-$run_id"
lease_key=maoshang/joyho-150/f473a97af3d77b6bd39d5a0ae0e6725869a00d83/8830882212f69f5aa646a0c627b7c405d773031e/tasks-http-pg-smoke
lease=$(python3 "$flow_ops/execution_lease.py" inspect --key "$lease_key")
if python3 -c 'import json,sys; raise SystemExit(0 if json.loads(sys.argv[1]).get("lock_held") else 1)' "$lease"; then
  echo 'Refusing cleanup while this task lease is held.' >&2
  exit 75
fi
unit="joy150-tasks-${run_id: -12}.service"
pid=$(systemctl --user show "$unit" --property=MainPID --value 2>/dev/null || true)
if [[ ( $pid != 0 && -n $pid ) || $(systemctl --user is-active "$unit" 2>/dev/null || true) == active ]]; then
  systemctl --user stop "$unit"
  [[ $(systemctl --user show "$unit" --property=MainPID --value 2>/dev/null || true) == 0 ]]
fi
[[ ! -d "/sys/fs/cgroup/user.slice/user-$UID.slice/user@$UID.service/app.slice/$unit" ]]
while read -r container; do
  [[ -n $container ]] && docker rm -v "$container" >/dev/null
done < <(docker container ls -aq --filter "label=org.maoshang.run=$run_id" --filter 'label=org.maoshang.task=joyho-150')
if [[ -e $root || -L $root ]]; then
  [[ ! -L $root && -f "$root/.task-owner" && $(cat "$root/.task-owner") == "$run_id" ]]
  for candidate in be fe; do
    if [[ -f "$root/source/$candidate.flow.json" ]]; then
      python3 "$flow_ops/prepare_workspace.py" --out "$root/source/$candidate" --cleanup >/dev/null
    fi
  done
  rm -rf -- "$root"
fi
if [[ -e $staging || -L $staging ]]; then
  [[ ! -L $staging && -f "$staging/.task-owner" && $(cat "$staging/.task-owner") == "$run_id" ]]
  rm -rf -- "$staging"
fi
[[ ! -e $root && ! -e $staging ]]
printf 'cleanup_verified private_root_removed=true receipt_staging_removed=true lease_generation=%s\n' \
  "$(python3 -c 'import json,sys; print(json.loads(sys.argv[1]).get("generation","unknown"))' "$lease")"
