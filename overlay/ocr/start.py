"""Start the public OCR service with operator-supplied files and retained state."""

import fcntl
import hashlib
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile


PACKAGE = Path(__file__).resolve().parent


def check_private_file(path, description, *, token=False):
    try:
        if path.is_file():
            with path.open('rb') as source:
                content = source.read() if token else source.read(1)
                if token:
                    content = content.strip(b' \t\r\n')
                    if content and not re.fullmatch(rb'[!-~]{32,}', content):
                        raise SystemExit(f'OCR startup requires {description} to contain at least 32 visible ASCII characters.')
                if content:
                    return
    except OSError:
        pass
    raise SystemExit(f'OCR startup requires a readable, nonempty {description}.')


def cache_is_ready(marker, fingerprint):
    try:
        return marker.read_text(encoding='ascii').strip() == fingerprint
    except (OSError, UnicodeError):
        return False


def prepare_dependencies(runtime, env):
    requirements = PACKAGE / 'requirements.txt'
    fingerprint = hashlib.sha256(requirements.read_bytes()).hexdigest()
    vendor = runtime / f'vendor-{fingerprint[:16]}'
    runtime.mkdir(parents=True, exist_ok=True)
    with vendor.with_suffix('.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if cache_is_ready(vendor / '.ready', fingerprint):
            return vendor

        with tempfile.TemporaryDirectory(prefix=f'{vendor.name}.install-', dir=runtime) as temporary:
            staging = Path(temporary)
            command = [sys.executable, '-m', 'pip', '--isolated', 'install', '--disable-pip-version-check',
                       '--no-input', '--no-cache-dir', '--only-binary=:all:', '--target', str(staging),
                       '-r', str(requirements)]
            subprocess.run(command, env={**env, 'TMPDIR': str(runtime)}, check=True,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            (staging / '.ready').write_text(fingerprint, encoding='ascii')
            if vendor.exists():
                shutil.rmtree(vendor)
            staging.rename(vendor)
    return vendor


def main():
    env = os.environ.copy()
    env.pop('ADI_PRIVATE_PAYLOAD', None)
    env.pop('PYTHONPATH', None)
    env['PYTHONDONTWRITEBYTECODE'] = '1'
    runtime = Path(env.get('ADI_RUNTIME_DIR') or '/tmp/patron-adi')
    skill = Path(env.get('ADI_SKILL_DIR') or runtime / 'private-skill')
    token = Path(env.get('ADI_TOKEN_FILE') or runtime / 'ocr-token')
    data = Path(env.get('ADI_DATA_DIR') or runtime / 'data')

    for name in ('adi_convert.py', 'azure_credentials.py'):
        check_private_file(skill / 'scripts' / name, f'ADI_SKILL_DIR/scripts/{name}')
    check_private_file(token, 'ADI_TOKEN_FILE (ocr-token)', token=True)

    try:
        vendor = prepare_dependencies(runtime, env)
    except (OSError, subprocess.CalledProcessError):
        raise SystemExit('Could not prepare pinned OCR dependencies; check the writable runtime directory and package access.') from None

    env.update(ADI_SKILL_DIR=str(skill), ADI_TOKEN_FILE=str(token), ADI_DATA_DIR=str(data),
               PYTHONPATH=str(vendor))
    os.execve(sys.executable, [sys.executable, str(PACKAGE / 'service.py')], env)


if __name__ == '__main__':
    os.umask(0o077)
    main()
