#!/usr/bin/env python3
"""External OCR adapter. The operator supplies the private ADI skill separately.

No Azure credentials or private converter code are distributed with this adapter.
HTTP access is limited to the operator's internal network and bearer token.
"""
from __future__ import annotations

from datetime import datetime, timezone
import hashlib
import hmac
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import io
import json
import os
from pathlib import Path
import re
import sqlite3
import sys
import threading
import warnings

from PIL import Image, ImageSequence
from pypdf import PdfReader, PdfWriter
from pypdf.generic import (ArrayObject, DecodedStreamObject, DictionaryObject,
                           NameObject, NumberObject)

MAX_INPUT = 64 * 1024 * 1024
BRIDGE_REVISION = 1


class BridgeError(Exception):
    pass


def sha(data):
    return hashlib.sha256(data).hexdigest()


def to_pdf(data):
    """Preserve PDF bytes or embed image pixels without resizing/recompression."""
    if data.lstrip()[:5] == b'%PDF-':
        return data
    try:
        image = Image.open(io.BytesIO(data))
        writer = PdfWriter()
        for frame in ImageSequence.Iterator(image):
            if frame.mode in ('RGBA', 'LA') or 'transparency' in frame.info:
                rgba = frame.convert('RGBA')
                rgb = Image.new('RGB', frame.size, 'white')
                rgb.paste(rgba, mask=rgba.getchannel('A'))
            else:
                rgb = frame.convert('RGB')
            width, height = rgb.size
            stream = DecodedStreamObject()
            stream.set_data(rgb.tobytes())
            stream = stream.flate_encode()
            stream.update({NameObject('/Type'): NameObject('/XObject'),
                           NameObject('/Subtype'): NameObject('/Image'),
                           NameObject('/Width'): NumberObject(width),
                           NameObject('/Height'): NumberObject(height),
                           NameObject('/ColorSpace'): NameObject('/DeviceRGB'),
                           NameObject('/BitsPerComponent'): NumberObject(8)})
            # Pixel-to-point scale is cosmetic; every original pixel is retained.
            page = writer.add_blank_page(width=width / 2, height=height / 2)
            page[NameObject('/Resources')] = DictionaryObject({NameObject('/XObject'): DictionaryObject({NameObject('/Image0'): writer._add_object(stream)})})
            content = DecodedStreamObject()
            content.set_data(f'q {width / 2} 0 0 {height / 2} 0 0 cm /Image0 Do Q'.encode('ascii'))
            page[NameObject('/Contents')] = writer._add_object(content)
        result = io.BytesIO()
        writer.write(result)
        return result.getvalue()
    except Exception:
        raise BridgeError('Unsupported or invalid PDF/image input; no Azure request was sent.') from None


def patron_markdown(wrapper):
    """Translate verified ADI page spans into Patron's existing citation markers."""
    expected = wrapper['source']['page_count']
    result, coverage = [], []
    for chunk in wrapper['chunks']:
        analysis = chunk['response']['analyzeResult']
        content = analysis['content']
        mapping = {m['local_page']: m['source_page'] for m in chunk['page_map']}
        pages = sorted(analysis['pages'], key=lambda p: p['pageNumber'])
        if analysis.get('stringIndexType', 'unicodeCodePoint') != 'unicodeCodePoint':
            raise BridgeError('Azure returned unsupported page boundaries; raw results were retained.')
        starts = []
        for page in pages:
            spans = page.get('spans') or []
            valid = [s['offset'] for s in spans if isinstance(s.get('offset'), int)
                     and isinstance(s.get('length'), int)
                     and 0 <= s['offset'] <= s['offset'] + s['length'] <= len(content)]
            if len(pages) == 1 and not spans:
                valid = [0]
            if not valid or (spans and len(valid) != len(spans)):
                raise BridgeError('Azure page boundaries are missing; raw results were retained instead of inventing citations.')
            starts.append(min(valid))
        if starts != sorted(set(starts)):
            raise BridgeError('Azure page boundaries overlap or are out of order; raw results were retained.')
        for index, page in enumerate(pages):
            number = mapping[page['pageNumber']]
            start = 0 if index == 0 else starts[index]
            end = starts[index + 1] if index + 1 < len(starts) else len(content)
            result.append(f'[Page {number}]\n{content[start:end].strip()}')
            coverage.append(number)
    if coverage != list(range(1, expected + 1)):
        raise BridgeError('Azure output has incomplete source-page coverage.')
    return '\n\n'.join(result) + '\n'


class Bridge:
    def __init__(self, directory, converter, client, *, budget=500):
        self.directory = Path(directory)
        self.directory.mkdir(parents=True, exist_ok=True)
        self.converter, self.client, self.budget = converter, client, budget
        self.lock = threading.Lock()
        version = json.dumps({'options': converter.OPTIONS, 'bridge': BRIDGE_REVISION}, sort_keys=True)
        converter_file = getattr(converter, '__file__', None)
        if converter_file:
            version += sha(Path(converter_file).read_bytes())
        self.fingerprint = sha(version.encode())
        with self.database() as db:
            db.execute('CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, month TEXT NOT NULL, pages INTEGER NOT NULL, state TEXT NOT NULL, output_sha TEXT, error TEXT)')

    def database(self):
        return sqlite3.connect(self.directory / 'ledger.sqlite', timeout=30)

    def usage(self):
        month = datetime.now(timezone.utc).strftime('%Y-%m')
        with self.database() as db:
            count = db.execute('SELECT COALESCE(SUM(pages),0) FROM jobs WHERE month=?', (month,)).fetchone()[0]
        return {'month': month, 'reserved_pages': count, 'bridge_budget': self.budget,
                'scope': 'This bridge only; not the Azure account remaining quota.'}

    def convert(self, data):
        if not data or len(data) > MAX_INPUT:
            raise BridgeError('Input is empty or exceeds the 64 MiB bridge limit.')
        key = sha(self.fingerprint.encode() + data)
        with self.lock:
            directory = self.directory / 'cache' / key
            output = directory / 'patron.md'
            with self.database() as db:
                existing = db.execute('SELECT pages,state,output_sha FROM jobs WHERE id=?', (key,)).fetchone()
            if existing:
                pages, state, expected_sha = existing
                if state != 'complete':
                    raise BridgeError('A previous attempt is incomplete or failed. Automatic resubmission is disabled; inspect the retained result/ledger first.')
                if not output.is_file() or sha(output.read_bytes()) != expected_sha:
                    raise BridgeError('OCR cache integrity check failed; no automatic Azure resubmission was made.')
                return {'markdown': output.read_text(encoding='utf-8'), 'pages': pages, 'cached': True, 'engine': 'azure-adi-layout', 'cloud': True}

            directory.mkdir(parents=True, exist_ok=True)
            source = directory / 'source.pdf'
            source.write_bytes(to_pdf(data))
            try:
                _, pages = self.converter.prepare_chunks(source)
            except Exception as error:
                raise BridgeError(str(error)) from None
            month = datetime.now(timezone.utc).strftime('%Y-%m')
            with self.database() as db:
                db.execute('BEGIN IMMEDIATE')
                used = db.execute('SELECT COALESCE(SUM(pages),0) FROM jobs WHERE month=?', (month,)).fetchone()[0]
                if used + pages > self.budget:
                    raise BridgeError('Monthly free-tier bridge budget would be exceeded; no Azure request was sent.')
                # Reserve before remote I/O. Ambiguous failures remain reserved.
                db.execute('INSERT INTO jobs(id,month,pages,state) VALUES(?,?,?,?)', (key, month, pages, 'submitted'))
            try:
                receipt = self.converter.convert_pdf(source, Path('source.pdf'), directory / 'result', self.client)
                raw = json.loads(Path(receipt['adi_json']).read_text(encoding='utf-8'))
                markdown = patron_markdown(raw)
                substantive = re.sub(r'\[Page \d+\]|<!--.*?-->', '', markdown, flags=re.S).strip()
                if not substantive:
                    raise BridgeError('Azure returned no document text; no empty result was indexed.')
                output.write_text(markdown, encoding='utf-8')
                with self.database() as db:
                    db.execute('UPDATE jobs SET state=?,output_sha=? WHERE id=?', ('complete', sha(output.read_bytes()), key))
            except Exception as error:
                # The supplied converter exposes credential-safe ConversionError messages.
                safe = str(error) if isinstance(error, (BridgeError, self.converter.ConversionError)) else 'OCR conversion failed; inspect private service state.'
                with self.database() as db:
                    db.execute('UPDATE jobs SET state=?,error=? WHERE id=?', ('failed', safe, key))
                raise BridgeError(safe) from None
            return {'markdown': markdown, 'pages': pages, 'cached': False, 'engine': 'azure-adi-layout', 'cloud': True}


def serve(bridge, token, address='0.0.0.0', port=8097):
    if len(token) < 32:
        raise ValueError('A private service token of at least 32 characters is required.')

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_):
            pass  # No input names, content, credentials or raw cloud errors in access logs.

        def reply(self, code, body):
            payload = json.dumps(body, ensure_ascii=False).encode('utf-8')
            self.send_response(code)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(payload)))
            self.end_headers()
            try:
                self.wfile.write(payload)
            except (BrokenPipeError, ConnectionResetError):
                pass

        def authorized(self):
            supplied = self.headers.get('Authorization', '')
            return hmac.compare_digest(supplied, 'Bearer ' + token)

        def do_GET(self):
            if self.path == '/health':
                self.reply(200, {'status': 'ok', 'engine': 'azure-adi-layout', 'cloud': True})
            elif self.path == '/usage' and self.authorized():
                self.reply(200, bridge.usage())
            else:
                self.reply(401, {'error': 'Unauthorized'})

        def do_POST(self):
            if self.path != '/v1/ocr' or not self.authorized():
                self.reply(401, {'error': 'Unauthorized'})
                return
            try:
                length = int(self.headers.get('Content-Length', '0'))
                if not 0 < length <= MAX_INPUT:
                    self.reply(413, {'error': 'Invalid or oversized input'})
                    return
                data = self.rfile.read(length)
                if len(data) != length:
                    self.reply(400, {'error': 'Incomplete request body'})
                    return
                self.reply(200, bridge.convert(data))
            except (BridgeError, ValueError) as error:
                self.reply(422, {'error': str(error)})

    ThreadingHTTPServer((address, port), Handler).serve_forever()


def main():
    skill = Path(os.environ.get('ADI_SKILL_DIR', '/private-skill'))
    sys.path.insert(0, str(skill / 'scripts'))
    try:
        # Warnings from private imports can include the source line containing a credential.
        with warnings.catch_warnings(action='ignore'):
            import adi_convert
            import azure_credentials
            client = adi_convert.AzureClient(azure_credentials.AZURE_ENDPOINT, azure_credentials.AZURE_API_KEY)
    except (Exception, SystemExit):
        raise SystemExit('OCR private converter or Azure credentials could not be initialized.') from None
    bridge = Bridge(os.environ.get('ADI_DATA_DIR', '/data'), adi_convert, client)
    token = Path(os.environ.get('ADI_TOKEN_FILE', '/run/secrets/ocr-token')).read_text().strip()
    serve(bridge, token, port=int(os.environ.get('PORT', '8097')))


if __name__ == '__main__':
    main()
