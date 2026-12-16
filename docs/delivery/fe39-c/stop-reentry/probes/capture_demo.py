"""A real unittest run for collector statistics only; imports no application."""
import hashlib
import json
from pathlib import Path
import sys
import time
import unittest


class CollectionDemo(unittest.TestCase):
    def test_digest_and_observation_interval(self):
        self.assertEqual(hashlib.sha256(b'abc').hexdigest(),
                         'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
        time.sleep(0.2)

    @unittest.skip('explicit collector skip; no application verification in this task')
    def test_application_is_outside_this_demonstration(self):
        pass


if __name__ == '__main__':
    result = unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(CollectionDemo))
    skipped = len(result.skipped)
    failed = len(result.failures) + len(result.errors)
    Path(sys.argv[1]).write_text(json.dumps({
        'schema': 'capture-demo-unittest-v1',
        'statistics': {'files': 1, 'cases': result.testsRun, 'passed': result.testsRun - skipped - failed,
                       'failed': failed, 'skipped': skipped, 'todo': 0},
        'boundary': 'collector demonstration only; no application tests executed',
    }, indent=2) + '\n')
    sys.exit(0 if result.wasSuccessful() else 1)
