import re
import sys
import types
import unittest
from pathlib import Path

PIPELINE_DIR = Path(__file__).resolve().parent.parent / 'pipeline'
sys.path.insert(0, str(PIPELINE_DIR))

# Stub common so commentary.py pure helpers can be tested without optional HTTP/numpy deps.
common_stub = types.ModuleType('common')
common_stub.BROWSER_HEADERS = {}
common_stub.download = None
common_stub.http_get = None
common_stub.log = lambda *a, **k: None
sys.modules.setdefault('common', common_stub)

import commentary  # noqa: E402


class CommentaryTests(unittest.TestCase):
    def test_iod_tag_avoids_subtropical_dipoles(self):
        self.assertIn('iod', commentary.briefing_tags('The Indian Ocean Dipole was positive in November.'))
        self.assertIn('iod', commentary.briefing_tags('The DMI fell below threshold.'))
        self.assertNotIn('iod', commentary.briefing_tags('The Subtropical Indian Ocean Dipole remained weak.'))
        self.assertNotIn('iod', commentary.briefing_tags('The South Atlantic Subtropical Dipole weakened.'))

    def test_bullets_degree_c_cleanup_preserves_words(self):
        text = '- Temperature rose by 2 oC over the basin while noChange occurred in the cloud deck.'
        bullets = commentary._bullets(text)
        self.assertEqual(len(bullets), 1)
        self.assertIn('2 °C', bullets[0])
        self.assertIn('noChange', bullets[0])

    def test_date_parsing(self):
        self.assertEqual(commentary._date('Issued 10 December 2026'), '2026-12-10')
        self.assertEqual(commentary._date('December 10, 2026'), '2026-12-10')


if __name__ == '__main__':
    unittest.main()
