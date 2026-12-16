"""Real subprocess regressions for the evidence collector, without app inputs."""
import json
from pathlib import Path
import signal
import subprocess
import sys
import tempfile
import unittest


COLLECTOR = Path(__file__).with_name('capture.py')
RESULT = {'testResults': [{'assertionResults': [
    {'status': 'passed'}, {'status': 'skipped'}, {'status': 'todo'},
]}]}


class CaptureTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory(prefix='capture-regression-')
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.app = self.root / 'repo' / 'apps' / 'web'
        self.app.mkdir(parents=True)
        self.out = self.root / 'evidence'
        (self.app / 'input.txt').write_text('committed input\n')
        subprocess.run(['git', 'init', '-q', str(self.root / 'repo')], check=True)
        subprocess.run(['git', '-C', str(self.root / 'repo'), 'add', '.'], check=True)
        subprocess.run(['git', '-C', str(self.root / 'repo'), '-c', 'user.name=Collector Test',
                        '-c', 'user.email=collector@example.invalid', 'commit', '-qm', 'fixture'], check=True)

    def capture(self, code, *, stats=None, executable=sys.executable):
        argv = [sys.executable, str(COLLECTOR), '--label', 'attempt', '--scope', 'TOOLING_ONLY',
                '--actor-role', 'collector-test', '--run-id', 'test-run', '--cwd', str(self.app),
                '--out', str(self.out), '--input', 'input.txt']
        if stats is not None:
            argv += ['--stats-json', str(stats)]
        argv += ['--', executable, '-c', code]
        result = subprocess.run(argv, cwd=self.root, capture_output=True, text=True, timeout=15)
        path = self.out / 'attempt.json'
        return result, json.loads(path.read_text()) if path.exists() else None

    def write_result(self, path='results.json', result=RESULT):
        return ("import time; from pathlib import Path; time.sleep(0.15); "
                f"Path({str(path)!r}).write_text({json.dumps(result)!r})")

    def test_relative_statistics_use_command_cwd(self):
        result, record = self.capture(self.write_result(), stats='results.json')
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(record['statisticsFile']['path'], str(self.app / 'results.json'))
        self.assertEqual(record['statistics']['passed'], 1)
        self.assertEqual(record['statistics']['skippedOrPending'], 1)
        self.assertEqual(record['statistics']['todo'], 1)
        self.assertEqual(record['inputs'][0]['repositoryPath'], 'apps/web/input.txt')

    def test_absolute_statistics_still_work(self):
        path = self.app / 'absolute.json'
        result, record = self.capture(self.write_result(path), stats=path)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(record['statistics']['cases'], 3)

    def test_existing_statistics_are_rejected_before_command_runs(self):
        path = self.app / 'results.json'
        original = json.dumps(RESULT)
        path.write_text(original)
        result, record = self.capture("from pathlib import Path; Path('ran').touch()", stats=path)
        self.assertEqual(result.returncode, 2, result.stderr)
        self.assertIn('statistics file already exists', result.stderr)
        self.assertFalse((self.app / 'ran').exists())
        self.assertEqual(path.read_text(), original)
        self.assertIsNone(record)

    def test_launch_failure_finishes_record(self):
        result, record = self.capture('', executable=str(self.root / 'missing-executable'))
        self.assertEqual(result.returncode, 2, result.stderr)
        self.assertEqual(record['state'], 'COMPLETE')
        self.assertIsNone(record['childExitCode'])
        self.assertEqual(record['wrapperExitCode'], 2)
        self.assertTrue(any('child launch failed' in error for error in record['collectionErrors']))
        self.assertEqual(record['launchError']['type'], 'FileNotFoundError')
        self.assertEqual(record['raw']['bytes'], 0)

    def test_child_failure_survives_missing_statistics(self):
        result, record = self.capture('import time; time.sleep(0.15); raise SystemExit(7)', stats='missing.json')
        self.assertEqual(result.returncode, 7, result.stderr)
        self.assertEqual(record['childExitCode'], 7)
        self.assertIsNone(record['statistics'])
        self.assertTrue(record['collectionErrors'])

    def test_signal_is_reported_separately(self):
        result, record = self.capture('import os,signal,time; time.sleep(0.15); os.kill(os.getpid(), signal.SIGTERM)')
        self.assertEqual(result.returncode, 128 + signal.SIGTERM, result.stderr)
        self.assertIsNone(record['childExitCode'])
        self.assertEqual(record['signal'], signal.SIGTERM)

    def test_changed_input_cannot_be_claimed_as_committed(self):
        (self.app / 'input.txt').write_text('uncommitted change\n')
        result, record = self.capture("from pathlib import Path; Path('ran').touch()")
        self.assertEqual(result.returncode, 2)
        self.assertFalse((self.app / 'ran').exists())
        self.assertIsNone(record)


if __name__ == '__main__':
    unittest.main()
