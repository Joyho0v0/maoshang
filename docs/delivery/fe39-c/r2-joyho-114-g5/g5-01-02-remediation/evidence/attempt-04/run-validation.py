#!/usr/bin/env python3
"""Run the requested G5 validation serially against the DevOps exact copy."""
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import shlex
import subprocess
import sys

EVIDENCE = Path(__file__).resolve().parent / 'retry-02'
COPY = Path('/media/dongli911/Software2/ZhuYunhao/joyho114-g5-validation-03-01a2682c')
PREPARE = Path('/media/dongli911/Software2/ZhuYunhao/ops/maoshang-flow/prepare_workspace.py')
LEASE = Path('/media/dongli911/Software2/ZhuYunhao/ops/maoshang-flow/execution_lease.py')
OWNER = '01a26852-c946-7326-a7ce-6db69b8c94c0'
KEY = 'maoshang/fe/87746a9f61d41eba1ce0b5a0041f67b198988791/g5-01-02-validation'
PREVIOUS_TREE = '650ce5b9bb8bd719314656da6a1653cd57d9d482'
EXPECTED = {
    'tree': '87746a9f61d41eba1ce0b5a0041f67b198988791',
    'test': '76aabc45c1c09719b59ab050e04cc3eb6ee3fc2a1a16f7b786dfc76df218283c',
    'root_lock': 'c3272301cf1fbfc17af23b63a15d239e9256aead9a3f202cbf8af5e1b2e1a79c',
    'web_lock': '67f9b523dadfcfbe6c630dd68ce823b3d93fe9238bb103dac22f9396f0ecfca4',
}


def utc():
    return datetime.now(timezone.utc).isoformat(timespec='microseconds')


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def run(argv, cwd=None):
    return subprocess.run(argv, cwd=cwd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)


def tree():
    result = run(['git', '-C', str(COPY), 'write-tree'])
    if result.returncode:
        raise RuntimeError(result.stderr.decode(errors='replace'))
    return result.stdout.decode().strip()


def inputs():
    paths = {
        'test': COPY / 'apps/web/src/core/stage9-review-adapter.test.ts',
        'root_lock': COPY / 'package-lock.json',
        'web_lock': COPY / 'apps/web/package-lock.json',
    }
    values = {name: sha(path) for name, path in paths.items()}
    values['tree'] = tree()
    return values


def main():
    EVIDENCE.mkdir(parents=True, exist_ok=True)
    raw = EVIDENCE / 'raw'
    raw.mkdir(exist_ok=True)
    receipt = json.loads(COPY.with_name(COPY.name + '.flow.json').read_text())
    if receipt.get('state') != 'ready' or receipt.get('composite_tree') != PREVIOUS_TREE:
        raise SystemExit('Validation copy ownership receipt/tree mismatch')
    observed = inputs()
    if observed != EXPECTED:
        raise SystemExit('Pre-run exact input mismatch: ' + json.dumps(observed, sort_keys=True))

    cpus = sorted(os.sched_getaffinity(0))[:2]
    if not cpus:
        raise SystemExit('No allowed CPUs in affinity mask')
    cpu_list = ','.join(map(str, cpus))
    commands = [
        ('target-test', ['npm', '--prefix', 'apps/web', 'test', '--', 'src/core/stage9-review-adapter.test.ts', '--maxWorkers=1', '--no-file-parallelism']),
        ('web-full-test', ['npm', '--prefix', 'apps/web', 'test', '--', '--maxWorkers=1', '--no-file-parallelism']),
        ('typecheck', ['npm', '--prefix', 'apps/web', 'run', 'typecheck']),
        ('lint', ['npm', '--prefix', 'apps/web', 'run', 'lint']),
    ]
    ledger = {
        'kind': 'joyho-114-g5-validation-attempt-v1',
        'attempt': '04-retry-02',
        'run_id': OWNER,
        'candidate_tree': EXPECTED['tree'],
        'previous_candidate_tree': PREVIOUS_TREE,
        'test_correction_patch_sha256': '6e713d174a616ad60b8f9fea16f6f6a4610b706eef94c14b95509ec85da08ed8',
        'copy_receipt': str(COPY.with_name(COPY.name + '.flow.json')),
        'base_commit': receipt.get('base_commit'),
        'base_tree': receipt.get('base_tree'),
        'input_sha256_before': observed,
        'runtime': {'node': 'v22.22.3', 'npm': '11.6.2', 'cpu_affinity': cpus, 'max_worker_count': 1},
        'lease': {'key': KEY, 'owner': OWNER, 'initial_generation': 0, 'expected_generation_per_command': 're-inspected after each completed command'},
        'steps': [],
    }
    for label, npm_argv in commands:
        inspect = run([sys.executable, str(LEASE), 'inspect', '--key', KEY])
        if inspect.returncode:
            raise SystemExit('Lease inspection failed before ' + label + ': ' + inspect.stderr.decode(errors='replace'))
        state = json.loads(inspect.stdout)
        if state.get('lock_held') or state.get('state_may_be_stale'):
            raise SystemExit('Lease is held or stale before ' + label + ': ' + json.dumps(state))
        generation = int(state['generation'])
        if not ledger['steps'] and generation != 0:
            raise SystemExit('Initial lease generation changed from the observed value 0: ' + json.dumps(state))
        inner = [
            '/usr/bin/time', '-v', 'taskset', '-c', cpu_list, *npm_argv,
        ]
        shell_command = 'exec ' + shlex.join(inner)
        command = [
            sys.executable, str(LEASE), 'run', '--key', KEY, '--owner', OWNER,
            '--expected-generation', str(generation), '--',
            sys.executable, str(PREPARE), '--out', str(COPY), '--run', '/bin/bash', '-c', shell_command,
        ]
        start = utc()
        result = run(command)
        end = utc()
        (raw / f'{label}.stdout.log').write_bytes(result.stdout)
        (raw / f'{label}.stderr.log').write_bytes(result.stderr)
        stderr_text = result.stderr.decode(errors='replace')
        time_match = re.search(r'Elapsed \(wall clock\) time \(h:mm:ss or m:ss\):\s*(.+)', stderr_text)
        cpu_match = re.search(r'User time \(seconds\):\s*([0-9.]+).*?System time \(seconds\):\s*([0-9.]+)', stderr_text, re.S)
        rss_match = re.search(r'Maximum resident set size \(kbytes\):\s*(\d+)', stderr_text)
        output = (result.stdout + b'\n' + result.stderr).decode(errors='replace')
        test_summary = [line.strip() for line in output.splitlines() if re.search(r'\b(Test Files|Tests|Assertions|Snapshots|Skipped|Todo)\b', line)]
        skipped = [line.strip() for line in output.splitlines() if re.search(r'\b(skipped|pending|todo)\b', line, re.I)]
        step = {
            'label': label,
            'argv': command,
            'npm_argv': npm_argv,
            'cwd': str(COPY),
            'start_utc': start,
            'end_utc': end,
            'expected_generation': generation,
            'exit': result.returncode,
            'elapsed': time_match.group(1).strip() if time_match else None,
            'user_cpu_seconds': cpu_match.group(1) if cpu_match else None,
            'system_cpu_seconds': cpu_match.group(2) if cpu_match else None,
            'peak_rss_kib': int(rss_match.group(1)) if rss_match else None,
            'stdout_sha256': hashlib.sha256(result.stdout).hexdigest(),
            'stderr_sha256': hashlib.sha256(result.stderr).hexdigest(),
            'summary_lines': test_summary,
            'skip_lines': skipped,
        }
        ledger['steps'].append(step)
        (EVIDENCE / 'command-ledger.json').write_text(json.dumps(ledger, ensure_ascii=False, indent=2) + '\n')
        if result.returncode:
            print(f'{label}: exit {result.returncode}; see raw logs', file=sys.stderr)
        else:
            print(f'{label}: exit 0; generation {generation}; see raw logs')
        if step['peak_rss_kib'] is not None and step['peak_rss_kib'] > 4 * 1024 * 1024:
            ledger['resource_limit_exceeded'] = 'peak RSS exceeded 4 GiB; later commands were not started'
            break

    after = inputs()
    ledger['input_sha256_after'] = after
    ledger['input_unchanged'] = after == EXPECTED
    ledger['all_commands_passed'] = len(ledger['steps']) == len(commands) and all(step['exit'] == 0 for step in ledger['steps'])
    ledger['finished_utc'] = utc()
    (EVIDENCE / 'command-ledger.json').write_text(json.dumps(ledger, ensure_ascii=False, indent=2) + '\n')
    if after != EXPECTED:
        raise SystemExit('Validation copy changed during run: ' + json.dumps(after, sort_keys=True))
    if not ledger['all_commands_passed']:
        raise SystemExit('At least one requested validation command failed')


if __name__ == '__main__':
    main()
