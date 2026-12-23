import os
import runpy
import struct
import tempfile
import unittest
from html.parser import HTMLParser
from pathlib import Path
from unittest.mock import patch

HOLM = Path(__file__).resolve().parents[1]
stage = runpy.run_path(str(HOLM / 'social/share_card.py'))['stage_share_card']


class Metadata(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags = {}

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'meta':
            self.tags[attrs.get('property', attrs.get('name'))] = attrs.get('content')


class ShareCardTest(unittest.TestCase):
    def test_public_html_and_image_need_no_session(self):
        with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ, ACTUAL_PUBLIC_ORIGIN='https://budget.example.org/'):
            out = Path(tmp)
            (out / 'web').mkdir()
            page = Metadata()
            page.feed(stage(out, HOLM / 'preview/welcome.html'))
            tags = page.tags
            self.assertEqual(tags['og:url'], 'https://budget.example.org/')
            self.assertEqual(tags['og:title'], 'Actual Budget')
            self.assertTrue(tags['og:description'])
            image, = (out / 'web').glob('*.png')
            self.assertEqual(tags['og:image'], tags['og:url'] + image.name)
            self.assertEqual(tags['twitter:image'], tags['og:image'])
            self.assertEqual(tags['twitter:card'], 'summary_large_image')
            data = image.read_bytes()
            self.assertEqual(data[:8], b'\x89PNG\r\n\x1a\n')
            self.assertEqual(struct.unpack('>II', data[16:24]), (1200, 630))

    def test_rejects_origins_with_paths_or_credentials(self):
        for origin in ['https://budget.test/private', 'https://person@budget.test', 'http://budget.test']:
            with self.subTest(origin=origin), patch.dict(os.environ, ACTUAL_PUBLIC_ORIGIN=origin):
                with self.assertRaises(ValueError):
                    stage(None, None)


if __name__ == '__main__':
    unittest.main()
