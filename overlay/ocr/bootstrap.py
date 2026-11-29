"""Unprivileged bootstrap for an operator-private Portainer stack.

The encoded deployment payload is supplied privately, never committed. Only the
service's own Docker volume is writable. No host filesystem bind is needed.
"""
import base64
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys

os.umask(0o077)
root = Path('/tmp/patron-adi')
root.mkdir(parents=True, exist_ok=True)
payload = json.loads(base64.b64decode(os.environ.pop('ADI_PRIVATE_PAYLOAD')))
allowed = {'service.py', 'requirements.txt', 'private-skill/scripts/adi_convert.py',
           'private-skill/scripts/azure_credentials.py', 'ocr-token'}
if set(payload) != allowed:
    raise SystemExit('Invalid private OCR payload manifest.')
for name, text in payload.items():
    path = root / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding='utf-8')
    path.chmod(0o600)
del payload
requirements = root / 'requirements.txt'
fingerprint = hashlib.sha256(requirements.read_bytes()).hexdigest()
vendor = root / ('vendor-' + fingerprint[:16])
marker = vendor / '.ready'
if not marker.is_file():
    vendor.mkdir(exist_ok=True)
    subprocess.run([sys.executable, '-m', 'pip', 'install', '--disable-pip-version-check',
                    '--no-cache-dir', '--target', str(vendor), '-r', str(requirements)], check=True)
    marker.write_text(fingerprint)
os.environ.update({'PYTHONPATH': str(vendor), 'ADI_SKILL_DIR': str(root / 'private-skill'),
                   'ADI_DATA_DIR': str(root / 'data'), 'ADI_TOKEN_FILE': str(root / 'ocr-token')})
os.execv(sys.executable, [sys.executable, str(root / 'service.py')])
