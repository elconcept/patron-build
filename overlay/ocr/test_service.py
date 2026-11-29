import importlib.util
import io
import json
from pathlib import Path
import tempfile
import types
import unittest

from PIL import Image
from pypdf import PdfReader, PdfWriter

spec = importlib.util.spec_from_file_location('service', Path(__file__).with_name('service.py'))
service = importlib.util.module_from_spec(spec)
spec.loader.exec_module(service)


def pdf(pages=1):
    writer = PdfWriter()
    for _ in range(pages):
        writer.add_blank_page(width=600, height=800)
    out = io.BytesIO()
    writer.write(out)
    return out.getvalue()


class FakeConverter:
    OPTIONS = {'model': 'prebuilt-layout', 'api_version': 'test'}
    ConversionError = RuntimeError

    def __init__(self):
        self.calls = 0
        self.fail = False

    def prepare_chunks(self, path):
        return [], len(PdfReader(path).pages)

    def convert_pdf(self, source, relative, output, client):
        self.calls += 1
        if self.fail:
            raise RuntimeError('Upload outcome is uncertain; no retry.')
        pages = len(PdfReader(source).pages)
        result = {'schema': 'test', 'source': {'page_count': pages}, 'chunks': []}
        for number in range(1, pages + 1):
            content = f'Test page {number}: 12345.67 PLN.\n'
            result['chunks'].append({'original_pages': [number], 'page_map': [{'local_page': 1, 'source_page': number}], 'response': {'analyzeResult': {'content': content, 'stringIndexType': 'unicodeCodePoint', 'pages': [{'pageNumber': 1, 'spans': [{'offset': 0, 'length': len(content)}]}]}}})
        output.mkdir(parents=True, exist_ok=True)
        raw = output / 'source.adi.json'
        raw.write_text(json.dumps(result))
        return {'adi_json': str(raw), 'source_pages': pages}


class OcrOverlayTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.converter = FakeConverter()
        self.bridge = service.Bridge(Path(self.tmp.name), self.converter, object(), budget=5)

    def tearDown(self):
        self.tmp.cleanup()

    def test_page_markers_and_content_cache_survive_service_restart(self):
        first = self.bridge.convert(pdf(3))
        again = service.Bridge(Path(self.tmp.name), self.converter, object(), budget=5).convert(pdf(3))
        self.assertEqual(self.converter.calls, 1)
        self.assertFalse(first['cached'])
        self.assertTrue(again['cached'])
        self.assertEqual(first['pages'], 3)
        for number in range(1, 4):
            self.assertIn(f'[Page {number}]', first['markdown'])
        self.assertEqual(self.bridge.usage()['reserved_pages'], 3)

    def test_failed_submission_is_not_automatically_resubmitted(self):
        self.converter.fail = True
        with self.assertRaises(service.BridgeError):
            self.bridge.convert(pdf(2))
        with self.assertRaisesRegex(service.BridgeError, 'previous'):
            self.bridge.convert(pdf(2))
        self.assertEqual(self.converter.calls, 1)
        self.assertEqual(self.bridge.usage()['reserved_pages'], 2)

    def test_monthly_cap_rejects_before_remote_submission(self):
        self.bridge.convert(pdf(4))
        with self.assertRaisesRegex(service.BridgeError, 'budget'):
            self.bridge.convert(pdf(2))
        self.assertEqual(self.converter.calls, 1)

    def test_image_is_embedded_at_original_pixel_resolution(self):
        original = Image.new('RGB', (211, 307), 'white')
        raw = io.BytesIO()
        original.save(raw, 'PNG')
        out = service.to_pdf(raw.getvalue())
        reader = PdfReader(io.BytesIO(out))
        image = reader.pages[0]['/Resources']['/XObject']['/Image0'].get_object()
        self.assertEqual((image['/Width'], image['/Height']), original.size)
        self.assertEqual(image.get_data(), original.tobytes())
        self.assertEqual(self.bridge.convert(raw.getvalue())['pages'], 1)

    def test_invalid_input_does_not_consume_budget(self):
        with self.assertRaises(service.BridgeError):
            self.bridge.convert(b'not a document')
        self.assertEqual(self.bridge.usage()['reserved_pages'], 0)
        self.assertEqual(self.converter.calls, 0)

    def test_missing_page_boundaries_fail_without_inventing_citations(self):
        raw = {'source': {'page_count': 2}, 'chunks': [{'original_pages': [1, 2], 'page_map': [{'local_page': 1, 'source_page': 1}, {'local_page': 2, 'source_page': 2}], 'response': {'analyzeResult': {'content': 'A table', 'pages': [{'pageNumber': 1}, {'pageNumber': 2}]}}}]}
        with self.assertRaisesRegex(service.BridgeError, 'page boundaries'):
            service.patron_markdown(raw)

    def test_corrupted_cached_output_does_not_trigger_paid_resubmission(self):
        self.bridge.convert(pdf(1))
        for path in Path(self.tmp.name).rglob('patron.md'):
            path.write_text('corrupt')
        with self.assertRaisesRegex(service.BridgeError, 'cache'):
            self.bridge.convert(pdf(1))
        self.assertEqual(self.converter.calls, 1)


if __name__ == '__main__':
    unittest.main()
