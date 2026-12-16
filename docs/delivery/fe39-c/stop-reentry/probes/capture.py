"""Record a foreground command; evidence tooling only, never application code."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import resource
import subprocess
import sys
import time
from datetime import datetime, timezone


def utc():
    return datetime.now(timezone.utc).isoformat()


def digest(path):
    data = path.read_bytes()
    return {"path": str(path), "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}


def group_rss(pgid):
    total = 0
    for item in Path('/proc').iterdir():
        if not item.name.isdigit():
            continue
        try:
            if os.getpgid(int(item.name)) == pgid:
                total += int((item / 'statm').read_text().split()[1]) * os.sysconf('SC_PAGE_SIZE')
        except (OSError, ValueError, IndexError):
            pass
    return total


def statistics(path):
    data = json.loads(path.read_text())
    if data.get('schema') == 'capture-demo-unittest-v1':
        return data['statistics']
    suites = data['testResults']
    assertions = [case for suite in suites for case in suite['assertionResults']]
    statuses = [case['status'] for case in assertions]
    return {"files": len(suites), "cases": len(assertions),
            "passed": statuses.count('passed'), "failed": statuses.count('failed'),
            "skippedOrPending": sum(statuses.count(x) for x in ('pending', 'skipped', 'disabled')),
            "todo": statuses.count('todo'),
            "otherStatuses": sorted(set(statuses) - {'passed', 'failed', 'pending', 'skipped', 'disabled', 'todo'})}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--label', required=True)
    parser.add_argument('--scope', required=True)
    parser.add_argument('--actor-role', required=True)
    parser.add_argument('--run-id', required=True)
    parser.add_argument('--cwd', required=True)
    parser.add_argument('--out', required=True)
    parser.add_argument('--stats-json')
    parser.add_argument('--input', action='append', default=[])
    parser.add_argument('command', nargs=argparse.REMAINDER)
    args = parser.parse_args()
    argv = args.command[1:] if args.command[:1] == ['--'] else args.command
    if not argv or Path(args.label).name != args.label:
        parser.error('a command and a single path-component label are required')
    cwd = Path(args.cwd).resolve()
    stats_path = None
    if args.stats_json:
        requested_stats = Path(args.stats_json)
        stats_path = (requested_stats if requested_stats.is_absolute() else cwd / requested_stats).resolve()
        if stats_path.exists():
            parser.error('statistics file already exists; use a fresh result path: ' + str(stats_path))
    out = Path(args.out).resolve()
    out.mkdir(parents=True, exist_ok=True)
    metadata = out / (args.label + '.json')
    raw = out / (args.label + '.log')
    if metadata.exists() or raw.exists():
        parser.error('use a new label; existing evidence is never overwritten')

    def git(*values):
        return subprocess.check_output(['git', '-C', str(cwd), *values], text=True).strip()

    git_root = Path(git('rev-parse', '--show-toplevel'))
    revision = git('rev-parse', 'HEAD')
    inputs = []
    for name in args.input:
        path = Path(name) if Path(name).is_absolute() else cwd / name
        path = path.resolve()
        relative = path.relative_to(git_root).as_posix()
        frozen = subprocess.check_output(['git', '-C', str(cwd), 'show', revision + ':' + relative])
        if frozen != path.read_bytes():
            parser.error('input differs from committed source: ' + relative)
        inputs.append({**digest(path), 'repositoryPath': relative,
                       'gitBlob': git('rev-parse', revision + ':' + relative)})

    cpus = sorted(os.sched_getaffinity(0))[:2]
    record = {"label": args.label, "scope": args.scope, "actorRole": args.actor_role, "runId": args.run_id,
              "sourceRevision": revision, "sourceTree": git('rev-parse', 'HEAD^{tree}'),
              "argv": argv, "cwd": str(cwd), "inputs": inputs, "utcStart": utc(),
              "collectorPython": sys.version, "requestedCpuAffinity": cpus,
              "env": {key: os.environ[key] for key in ('NODE_OPTIONS', 'VITE_STAGE9_MODE') if key in os.environ},
              "rssLimitBytes": 4 * 1024 ** 3, "rssSamplePeriodSeconds": 0.05,
              "resourceMethod": "process-group /proc samples; not a kernel hard limit; CPU time from child resource accounting",
              "rawStream": "stdout and stderr combined in exact emitted bytes", "state": "STARTED"}
    metadata.write_text(json.dumps(record, ensure_ascii=False, indent=2) + '\n')

    def child_setup():
        os.setsid()
        os.sched_setaffinity(0, cpus)

    before = resource.getrusage(resource.RUSAGE_CHILDREN)
    started = time.monotonic()
    peak, samples, observed = 0, 0, None
    code, launch_error = None, None
    with raw.open('wb') as stream:
        try:
            process = subprocess.Popen(argv, cwd=cwd, stdout=stream, stderr=subprocess.STDOUT, preexec_fn=child_setup)
        except (OSError, subprocess.SubprocessError) as error:
            launch_error = {'type': type(error).__name__, 'message': str(error),
                            'errno': getattr(error, 'errno', None)}
        else:
            while process.poll() is None:
                peak = max(peak, group_rss(process.pid))
                samples += 1
                try:
                    observed = sorted(os.sched_getaffinity(process.pid))
                except ProcessLookupError:
                    pass
                time.sleep(0.05)
            code = process.wait()
    after = resource.getrusage(resource.RUSAGE_CHILDREN)
    errors = []
    if launch_error is not None:
        errors.append('child launch failed: ' + launch_error['message'])
    stats = None
    stats_binding = None
    if stats_path is not None:
        try:
            stats = statistics(stats_path)
            stats_binding = digest(stats_path)
            if stats.get('otherStatuses'):
                errors.append('unclassified test statuses; inspect bound original result')
        except (OSError, ValueError, KeyError, TypeError) as error:
            errors.append('statistics unavailable: ' + str(error))
    if observed is None or len(observed) > 2 or samples == 0 or peak > record['rssLimitBytes']:
        errors.append('resource observation missing or outside requested bounds')
    record.update(state='COMPLETE', utcEnd=utc(), durationSeconds=time.monotonic() - started,
                  childExitCode=code if code is not None and code >= 0 else None,
                  signal=-code if code is not None and code < 0 else None, launchError=launch_error,
                  observedCpuAffinity=observed, rssSamples=samples, peakGroupRssBytes=peak,
                  cpuUserSeconds=after.ru_utime - before.ru_utime,
                  cpuSystemSeconds=after.ru_stime - before.ru_stime,
                  raw=digest(raw), statistics=stats, statisticsFile=stats_binding,
                  statisticsReason=None if args.stats_json else 'not a test command; no test counts inferred',
                  collectionErrors=errors)
    record['wrapperExitCode'] = (128 - code if code < 0 else code) if code else (2 if errors else 0)
    metadata.write_text(json.dumps(record, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps(record, ensure_ascii=False))
    return record['wrapperExitCode']


if __name__ == '__main__':
    sys.exit(main())
