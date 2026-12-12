#!/usr/bin/env bash
set -euo pipefail
umask 077

if [[ ${1:-} == inside ]]; then
  cd /task/source/be
  export HOME=/task/home TMPDIR=/task/tmp TMP=/task/tmp TEMP=/task/tmp
  export PATH=/node/bin:/usr/bin:/bin NODE_ENV=test
  api_pid= web_pid= control_pid=
  pframe() {
    bwrap --ro-bind /task/pgfs / --dev /dev --proc /proc --bind /task/state /state \
      --chdir /state --clearenv --setenv PATH /usr/local/bin:/usr/bin:/bin:/usr/lib/postgresql/16/bin \
      --setenv HOME /state -- "$@"
  }
  cleanup_inside() {
    local rc=$? pid
    trap - EXIT
    set +e
    for pid in "$control_pid" "$web_pid" "$api_pid"; do
      if [[ -n $pid ]]; then
        kill -TERM "$pid" 2>/dev/null
        wait "$pid" 2>/dev/null
      fi
    done
    if [[ -f /task/state/db/postmaster.pid ]]; then
      pframe pg_ctl -D /state/db -m fast -w -t 15 stop
      [[ $? == 0 && ! -f /task/state/db/postmaster.pid ]] || rc=91
    fi
    ss -H -ltn > /task/state/listeners-after.txt
    [[ ! -s /task/state/listeners-after.txt ]] || rc=92
    cp /task/state/listeners-after.txt /task/evidence/listeners-after.txt
    printf 'listeners_after_stop_empty=%s inside_exit=%s\n' \
      "$([[ ! -s /task/state/listeners-after.txt ]] && echo true || echo false)" "$rc"
    exit "$rc"
  }
  trap cleanup_inside EXIT
  trap 'exit 143' TERM INT

  [[ $(ip -o link show | cut -d: -f2 | xargs) == lo ]]
  [[ $(readlink /proc/self/ns/net) != "$HOST_NET_NS" ]]
  for path in be fe; do
    git -C "/task/source/$path" diff --quiet
    [[ $(git -C "/task/source/$path" write-tree) == "$(cat "/task/assets/${path}-tree.txt")" ]]
  done
  [[ $(node --version) == v22.22.3 ]]
  [[ $(npm --version) == 11.6.2 ]]
  [[ -f /task/.task-owner && $(cat /task/.task-owner) == "$TASK_RUN_ID" ]]
  pframe postgres --version | grep -F '16.15'
  for port in 31703 31704 31705; do
    ! ss -H -ltn | grep -q ":$port "
  done

  python3 /task/assets/dependency_preflight.py --cwd /task/source/be \
    --lock-sha256 c3272301cf1fbfc17af23b63a15d239e9256aead9a3f202cbf8af5e1b2e1a79c \
    --node-bin /node/bin --tool tsx > /task/evidence/be-preflight.json
  python3 /task/assets/dependency_preflight.py --cwd /task/source/fe/apps/web \
    --lock-sha256 67f9b523dadfcfbe6c630dd68ce823b3d93fe9238bb103dac22f9396f0ecfca4 \
    --node-bin /node/bin --tool vite > /task/evidence/fe-preflight.json
  sha256sum -c /task/assets/migrations.sha256 > /task/state/migration-manifest-check.txt
  : > /task/state/migrations-applied.tsv

  printf 'task_loopback_control=PASS api=31703 web=31704 postgres=31705\n'
  pframe initdb --no-locale -E UTF8 -D /state/db -U joy_owner \
    --auth-local=peer --auth-host=scram-sha-256 > /task/state/initdb.log 2>&1
  cat > /task/state/db/pg_hba.conf <<'HBA'
local all joy_owner peer
host joyho150_tasks task_runtime 127.0.0.1/32 scram-sha-256
HBA
  pframe pg_ctl -D /state/db -l /state/postgres.log -w -t 20 start \
    -o '-h 127.0.0.1 -p 31705 -k /state -c max_connections=12 -c shared_buffers=48MB -c max_parallel_workers=0 -c max_worker_processes=2 -c jit=off'
  admin() { pframe psql -X -w -v ON_ERROR_STOP=1 -h /state -p 31705 -U joy_owner "$@"; }
  admin -d postgres -q -c 'CREATE DATABASE joyho150_tasks TEMPLATE template0'

  while read -r digest migration; do
    [[ $digest =~ ^[0-9a-f]{64}$ && $migration == packages/database/migrations/*.sql ]]
    printf 'applying %s sha256=%s\n' "${migration##*/}" "$digest"
    admin -d joyho150_tasks -q -1 -f - < "/task/source/be/$migration" \
      > "/task/state/${migration##*/}.log" 2>&1
    printf '%s\t%s\t0\n' "${migration##*/}" "$digest" >> /task/state/migrations-applied.tsv
  done < /task/assets/migrations.sha256
  node /task/assets/migration-evidence.mjs
  cp /task/source/be.flow.json /task/evidence/be-export.json
  cp /task/source/fe.flow.json /task/evidence/fe-export.json

  local_pw=$(node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("hex"))')
  {
    printf "CREATE ROLE task_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 8 PASSWORD '%s';\n" "$local_pw"
    cat <<'SQL'
REVOKE ALL ON DATABASE joyho150_tasks FROM PUBLIC;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT CONNECT ON DATABASE joyho150_tasks TO task_runtime;
SELECT format('GRANT USAGE ON SCHEMA %I TO task_runtime; GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA %I TO task_runtime; GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA %I TO task_runtime;', nspname, nspname, nspname)
FROM pg_namespace WHERE nspname NOT LIKE 'pg_%' AND nspname NOT IN ('information_schema','public') \gexec
SQL
  } | admin -d joyho150_tasks -q > /task/state/grant-role.log 2>&1
  database_url="postgresql://task_runtime:${local_pw}@127.0.0.1:31705/joyho150_tasks"
  unset local_pw

  admin -d joyho150_tasks -q -f - < /task/assets/seed-fixture.sql > /task/state/seed.log 2>&1
  fixture_counts=$(admin -d joyho150_tasks -At -F '|' -c "SELECT
    (SELECT count(*) FROM org.organization WHERE id IN ('00000000-0000-4000-8000-000000001701','00000000-0000-4000-8000-000000001702')),
    (SELECT count(*) FROM org.business_group WHERE id IN ('00000000-0000-4000-8000-000000001703','00000000-0000-4000-8000-000000001704','00000000-0000-4000-8000-000000001705')),
    (SELECT count(*) FROM iam.user_account WHERE id IN ('00000000-0000-4000-8000-000000001710','00000000-0000-4000-8000-000000001711','00000000-0000-4000-8000-000000001713','00000000-0000-4000-8000-000000001714','00000000-0000-4000-8000-000000001717')),
    (SELECT count(*) FROM iam.role_permission rp JOIN iam.permission p ON p.id=rp.permission_id WHERE rp.role_id='00000000-0000-4000-8000-000000001724' AND p.code='task.read'),
    (SELECT count(*) FROM iam.data_scope_group WHERE scope_id='00000000-0000-4000-8000-000000001751'),
    (SELECT count(*) FROM iam.data_scope_group WHERE scope_id='00000000-0000-4000-8000-000000001753')")
  IFS='|' read -r org_count group_count identity_count no_read_permission scoped_group_count empty_group_count <<< "$fixture_counts"
  [[ $org_count == 2 && $group_count == 3 && $identity_count == 5 ]]
  [[ $no_read_permission == 0 && $scoped_group_count == 1 && $empty_group_count == 0 ]]
  printf '{"organizations":%s,"groups":%s,"identities":%s,"noReadTaskPermission":%s,"scopedGroupBindings":%s,"emptyGroupBindings":%s}\n' \
    "$org_count" "$group_count" "$identity_count" "$no_read_permission" "$scoped_group_count" "$empty_group_count" \
    > /task/evidence/fixture-counts.json

  node --input-type=module <<'CREDENTIALS'
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
const identities = [
  ['admin', 'joyho150-admin@example.test', 'joyho150-admin-subject'],
  ['scoped', 'joyho150-scoped@example.test', 'joyho150-scoped-subject'],
  ['empty-group-set', 'joyho150-empty-group-set@example.test', 'joyho150-empty-group-set-subject'],
  ['other-organization', 'joyho150-other-organization@example.test', 'joyho150-other-organization-subject'],
  ['no-task-read', 'joyho150-no-task-read@example.test', 'joyho150-no-task-read-subject'],
].map(([key, username, subject]) => ({ key, username, subject, password: randomBytes(32).toString('hex') }));
writeFileSync('/task/state/credentials.json', JSON.stringify({ schemaVersion: 1, identities }), { mode: 0o600, flag: 'wx' });
CREDENTIALS
  chmod 600 /task/state/credentials.json

  session_secret=$(node -e 'process.stdout.write(require("node:crypto").randomBytes(48).toString("hex"))')
  DATABASE_URL="$database_url" SESSION_SECRET="$session_secret" \
    TASK_ORGANIZATION_TIMEZONES_JSON='{"00000000-0000-4000-8000-000000001701":"Asia/Shanghai","00000000-0000-4000-8000-000000001702":"Asia/Shanghai"}' \
    TASK_FIXED_NOW=2026-11-23T00:00:00.000Z \
    TASK_CREDENTIALS_FILE=/task/state/credentials.json NODE_ENV=test HOST=127.0.0.1 PORT=31703 \
    node_modules/.bin/tsx tests/nonproduction/joyho-150-tasks/api-server.ts \
    > /task/state/api.log 2>&1 &
  api_pid=$!
  (cd /task/source/fe/apps/web && VITE_STAGE9_MODE=api exec node_modules/.bin/vite --config /task/source/fe/tests/nonproduction/joyho-150-tasks/vite.qa.config.mjs \
    --host 127.0.0.1 --port 31704 --strictPort) > /task/state/web.log 2>&1 &
  web_pid=$!
  write_service_failure() {
    python3 /task/assets/startup-diagnostics.py "$1" "$2" "$3" "$4" "$5" \
      /task/state/api.log /task/state/web.log > /task/evidence/startup-failure.json
  }
  for ((i=0;i<150;i++)); do
    api_ready=false web_ready=false
    api_status=$(curl -sS --max-time 1 -o /dev/null -w '%{http_code}' http://127.0.0.1:31703/api/v1/auth/csrf 2>/dev/null) || api_status=000
    web_status=$(curl -sS --max-time 1 -o /dev/null -w '%{http_code}' http://127.0.0.1:31704/ 2>/dev/null) || web_status=000
    [[ $api_status == 200 ]] && api_ready=true
    [[ $web_status == 200 ]] && web_ready=true
    if [[ $api_ready == true && $web_ready == true ]]; then break; fi
    if ! kill -0 "$api_pid" 2>/dev/null; then
      api_exit=unknown
      if wait "$api_pid"; then api_exit=0; else api_exit=$?; fi
      api_pid=
      write_service_failure api "$api_exit" running "$api_status" "$web_status"
      exit 1
    fi
    if ! kill -0 "$web_pid" 2>/dev/null; then
      web_exit=unknown
      if wait "$web_pid"; then web_exit=0; else web_exit=$?; fi
      web_pid=
      write_service_failure web running "$web_exit" "$api_status" "$web_status"
      exit 1
    fi
    sleep .1
  done
  if [[ $api_ready != true || $web_ready != true ]]; then
    write_service_failure startup-timeout running running "$api_status" "$web_status"
    exit 1
  fi
  visible=$(ss -H -ltn)
  for port in 31703 31704 31705; do grep -q "127.0.0.1:$port " <<< "$visible"; done
  [[ $(wc -l <<< "$visible") == 3 ]]
  printf '%s\n' "$visible" > /task/evidence/listeners-before.txt
  TASK_ORIGIN=http://127.0.0.1:31704 \
    TASK_CREDENTIALS_FILE=/task/state/credentials.json \
    TASK_SMOKE_EVIDENCE=/task/evidence/smoke.json \
    node tests/nonproduction/joyho-150-tasks/smoke.mjs > /task/state/smoke.log 2>&1
  cat /task/state/smoke.log
  task_counts=$(admin -d joyho150_tasks -At -F '|' -c "SELECT
    (SELECT count(*) FROM operations.task WHERE title LIKE 'JOYHO-150 %'),
    (SELECT count(*) FROM operations.task_activity a JOIN operations.task t ON t.id=a.task_id WHERE t.title LIKE 'JOYHO-150 %')")
  IFS='|' read -r task_count activity_count <<< "$task_counts"
  [[ $task_count == 3 && $activity_count -ge 1 ]]
  printf '{"tasks":%s,"activities":%s}\n' "$task_count" "$activity_count" > /task/evidence/task-counts.json

  printf 'api=127.0.0.1:31703\nweb=127.0.0.1:31704\npostgres=127.0.0.1:31705\norigin=http://127.0.0.1:31704\n' \
    > /task/evidence/listener-summary.txt
  unset database_url session_secret
  exit 0
fi

if [[ ${1:-} == namespace ]]; then
  [[ $# == 4 ]]
  root=$2 node_root=$3 owner=$4
  cg=$(cut -d: -f3 /proc/self/cgroup)
  exec bwrap --die-with-parent --unshare-pid --unshare-net --unshare-ipc --unshare-uts \
    --ro-bind /usr /usr --ro-bind /lib /lib --ro-bind /lib64 /lib64 --ro-bind /bin /bin \
    --ro-bind /etc/ssl/certs /etc/ssl/certs --proc /proc --dev /dev --tmpfs /run \
    --bind "$root/tmp" /tmp --bind "$root" /task --ro-bind "$node_root" /node \
    --ro-bind "/sys/fs/cgroup$cg" /task-cgroup --clearenv --setenv PATH /node/bin:/usr/bin:/bin \
    --setenv HOME /task/home --setenv OWNED_ROOT "$root" --setenv TASK_RUN_ID "$owner" \
    --setenv HOST_NET_NS "$(readlink /proc/self/ns/net)" \
    -- /bin/bash /task/assets/lifecycle.sh inside
fi

[[ ${1:-} == run && $# == 7 ]]
root=$2 node_root=$3 owner=$4 out=$5 flow_ops=$6 image_id=$7
case "$root" in */nonproduction/joyho-150-tasks/attempt-*) ;; *) echo 'Refusing non-task private root' >&2; exit 64 ;; esac
[[ ! -L $root && -d $root && -d $out ]]
[[ $owner =~ ^[A-Za-z0-9_-]{8,64}$ ]]
holder=
unit="joy150-tasks-${owner: -12}.service"
finalize_outer() {
  local rc=$? pid cg_removed=true docker_removed=true source_removed=true private_removed=false
  trap - EXIT
  set +e
  if [[ -n $holder ]]; then
    docker rm -v "$holder" >/dev/null 2>&1 || docker_removed=false
  fi
  pid=$(systemctl --user show "$unit" --property=MainPID --value 2>/dev/null)
  if [[ -z $pid ]] && ! systemctl --user is-active --quiet "$unit" 2>/dev/null; then pid=0; fi
  [[ $pid == 0 ]] || rc=94
  if [[ -d "/sys/fs/cgroup/user.slice/user-$UID.slice/user@$UID.service/app.slice/$unit" ]]; then
    cg_removed=false
    rc=94
  fi
  cp -a "$root/evidence/." "$out/" 2>/dev/null || rc=96
  for candidate in be fe; do
    if [[ -f "$root/source/$candidate.flow.json" ]]; then
      python3 "$flow_ops/prepare_workspace.py" --out "$root/source/$candidate" --cleanup >/dev/null || source_removed=false
    fi
  done
  if [[ -d $root && ! -L $root && $root == */nonproduction/joyho-150-tasks/attempt-* \
    && -f "$root/.task-owner" && $(cat "$root/.task-owner") == "$owner" ]]; then
    rm -rf -- "$root" || rc=98
  fi
  [[ ! -e $root ]] && private_removed=true
  if [[ $cg_removed != true || $docker_removed != true || $source_removed != true || $private_removed != true ]]; then rc=97; fi
  {
    printf 'postgres_data_removed=%s\n' "$private_removed"
    printf 'database_roles_and_database_removed=%s\n' "$private_removed"
    printf 'listeners_after_stop_empty=%s\n' "$([[ -f "$out/listeners-after.txt" && ! -s "$out/listeners-after.txt" ]] && echo true || echo false)"
    printf 'systemd_main_pid=%s\n' "${pid:-unknown}"
    printf 'systemd_cgroup_removed=%s\n' "$cg_removed"
    printf 'container_carrier_removed=%s\n' "$docker_removed"
    printf 'exact_exports_cleaned=%s\n' "$source_removed"
    printf 'private_root_removed=%s\n' "$private_removed"
    printf 'lifecycle_exit=%s\n' "$rc"
  } > "$out/cleanup-receipt.txt"
  exit "$rc"
}
trap finalize_outer EXIT
trap 'exit 143' TERM INT

printf '%s\n' "$image_id" > "$root/evidence/postgres-image-id.txt"
holder=$(docker create --network none --label "org.maoshang.task=joyho-150" --label "org.maoshang.run=$owner" "$image_id")
docker export "$holder" | tar --no-same-owner -xf - -C "$root/pgfs" --exclude=dev --exclude=./dev
docker rm -v "$holder" >/dev/null
holder=
install -d "$root/pgfs/state" "$root/pgfs/dev" "$root/pgfs/proc"
printf 'joy_owner:x:%s:%s::/state:/bin/sh\n' "$(id -u)" "$(id -g)" >> "$root/pgfs/etc/passwd"
systemd-run --user --quiet --wait --pipe --collect --unit="$unit" \
  -p CPUQuota=100% -p MemoryMax=3G -p TasksMax=256 -p RuntimeMaxSec=300 \
  -p TimeoutStopSec=20 -p KillMode=control-group \
  /bin/bash "$root/assets/lifecycle.sh" namespace "$root" "$node_root" "$owner"
