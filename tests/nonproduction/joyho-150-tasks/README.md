## JOYHO-150 Tasks isolated HTTP/PostgreSQL entry

This package replays the exact FE and BE candidates recorded in `candidates.json` in separate private source exports. The FE and BE trees differ, so the runner does not merge them. It layers only these task-scoped files onto their private copies: the FE Vite proxy config; the BE API launcher, Nest wiring check, and HTTP smoke. Product sources, contracts, lockfiles, and the signed migration files are not edited.

### Candidate and dependencies

- FE commit/tree: `18e5dbd64fbe423ead490aaea4286961e95237a0` / `f473a97af3d77b6bd39d5a0ae0e6725869a00d83`; the dev server explicitly uses `VITE_STAGE9_MODE=api`.
- BE commit/tree: `08afe0f956e64588fcfb948f448fba1ffe846021` / `8830882212f69f5aa646a0c627b7c405d773031e`; the private launcher calls `createApp({ localBusinessContract: 'JOYHO40_LOCAL', ... })` with `ControlledAuthenticationProvider`.
- Root dependency lock SHA-256: `c3272301cf1fbfc17af23b63a15d239e9256aead9a3f202cbf8af5e1b2e1a79c`; web lock SHA-256: `67f9b523dadfcfbe6c630dd68ce823b3d93fe9238bb103dac22f9396f0ecfca4`.
- Node/npm: `v22.22.3` / `11.6.2`. The runner copies the already-verified local npm content cache into the private attempt root, then runs `npm ci --offline --ignore-scripts`; it cannot download packages or write to the shared cache.
- Before taking the runtime lease, it runs the candidate's `npm run build:node` and initializes/closes `createApp` in a Nest wiring check. The API launcher imports those compiled candidate modules; running the uncompiled Nest sources through `tsx` omits the decorator metadata that dependency injection needs.
- The 18-entry migration manifest is byte-identical to the reviewed input (SHA-256 `a9d1c0fa594bfc61bc1d672495b96bde97f06c7c31558fd894321279e868dc45`).

The frontend and API use the same origin, `http://127.0.0.1:31704`. Vite proxies `/api` to the BE listener on `127.0.0.1:31703`; PostgreSQL listens on `127.0.0.1:31705`. All three listeners are inside a task-owned network namespace. No host port is published. The database is created from the locally present `postgres:16.15` image, receives migrations 001–018 in manifest order, and is deleted with the private data directory at shutdown.

### Synthetic access fixture

All accounts, organizations, groups, task rows, activities, session passwords, and session secrets are synthetic. The runner creates random passwords in a mode-0600 file in its private runtime root and passes that file only to the API launcher and smoke process. It does not put credentials in source, command arguments, logs, or evidence.

| Identity | Organization | Capability and task scope | Intended observation |
| --- | --- | --- | --- |
| `admin` | `1701` | `task.read`, `task.create`, `ALL_ORG` | Creates the visible task and a task in group `1704`. |
| `scoped` | `1701` | `task.read`, `GROUP_SET` containing only group `1703` | Reads the group `1703` task and its activity. |
| `empty-group-set` | `1701` | `task.read`, empty `GROUP_SET` | No group-scoped task is visible; independent QA expects 403 on detail/activity. |
| `no-task-read` | `1701` | `ALL_ORG`, without `task.read` | Independent QA expects 403 on detail/activity. |
| `other-organization` | `1702` | `task.read`, `task.create`, `ALL_ORG` | Creates the other-organization task; it must be isolated from organization `1701`. |

The groups are visible `1703`, same-organization hidden `1704`, and other-organization `1705`. The smoke creates all three task rows over authenticated HTTP; task creation also creates activity data. It then logs in as `scoped` and issues exactly one authorized GET to each bound endpoint:

- `GET /api/v2/tasks/{taskId}`
- `GET /api/v2/tasks/{taskId}/activity?page[size]=20`

The smoke asserts 200 for both, confirms the detail id matches the visible task, and confirms the activity response contains at least one row. Empty-scope/no-permission 403 and hidden/cross-organization/missing 404 checks are reserved for the independent JOYHO-138 QA run.

### Run

The FE source must be a local Git repository containing the exact FE commit. The BE source must be a local Git repository (a bare repository is supported) containing the exact signed BE commit. `run.sh` checks both full commit and tree IDs before exporting. The signed BE bundle is obtained using the Multica attachment CLI from JOYHO-40; this package does not fetch from the network.

```bash
bash tests/nonproduction/joyho-150-tasks/run.sh \
  <current-multica-run-id> <expected-lease-generation> \
  <fe-git-dir> <be-git-dir> \
  /media/dongli911/Software2/ZhuYunhao/ops/maoshang-flow
```

Pass the current lease generation reported by the existing host-local `execution_lease.py` inspector. The runner prepares a new, mode-0700 attempt root under `Software2/ZhuYunhao/nonproduction/joyho-150-tasks/`, verifies lock and migration digests, installs cached dependencies offline, builds and checks Nest wiring, then calls the existing lease with that fixed generation. The lifecycle is synchronous and keeps cleanup in the foreground.

`run.sh` writes the sanitized run result to `evidence/runtime-evidence.json`. It records exact source identities, offline preflight, each migration SHA and exit code, fixture counts, HTTP response semantics, listener shutdown, private-root removal, and the released lease generation. On startup failure it includes only a short service-log tail with database URLs, credential-like values, and long hex strings redacted. It excludes passwords, session cookies, session/database secrets, and environment dumps.

### Cleanup and recovery

Normal shutdown is handled by traps in `lifecycle.sh`: it closes Vite and API, stops PostgreSQL, verifies the isolated listener table is empty, checks the user systemd unit/cgroup, removes helper exports and the private root, and writes a cleanup receipt outside that root. `run.sh` then inspects the lease, assembles evidence, and removes its receipt staging directory.

If a shell is interrupted and leaves an attempt root or receipt staging directory, use the explicit, run-scoped recovery entry after confirming the lease is no longer held:

```bash
bash tests/nonproduction/joyho-150-tasks/cleanup.sh \
  <same-multica-run-id> \
  /media/dongli911/Software2/ZhuYunhao/ops/maoshang-flow
```

It checks the exact task owner marker, lease key, unit name, and container labels before removing only this run's runtime. It refuses cleanup while the lease is held.

The JSON in `evidence/runtime-evidence.json` is the same-run application and cleanup receipt. The lifecycle creates and removes its private database, runtime role, listeners, source exports, credentials, and task directory; it does not run a production migration or alter the signed migration set.
