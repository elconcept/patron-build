import hashlib
import importlib.util
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch


PACKAGE = Path(__file__).parent.resolve()
REQUIREMENTS = PACKAGE / 'requirements.txt'
FINGERPRINT = hashlib.sha256(REQUIREMENTS.read_bytes()).hexdigest()


class OcrStartupTests(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.skill = self.root / 'private-skill'
        scripts = self.skill / 'scripts'
        scripts.mkdir(parents=True)
        self.converter = scripts / 'adi_convert.py'
        self.credentials = scripts / 'azure_credentials.py'
        self.token = self.root / 'ocr-token'
        self.converter.write_bytes(b'# converter fixture\n')
        self.credentials.write_bytes(b'# credential fixture\n')
        self.token.write_bytes(b'fixture-token-00000000000000000000\n')
        self.launcher = PACKAGE / 'start.py'
        self.assertTrue(self.launcher.is_file(), 'The public OCR launcher is required')
        spec = importlib.util.spec_from_file_location('ocr_start', self.launcher)
        self.start = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.start)
        self.vendor = self.root / f'vendor-{FINGERPRINT[:16]}'

    def launch(self, *, env=None, install=None):
        with patch.dict(os.environ, {'ADI_RUNTIME_DIR': str(self.root), **(env or {})}, clear=True):
            with patch.object(self.start.subprocess, 'run', side_effect=install) as pip:
                with patch.object(self.start.os, 'execve') as handoff:
                    self.start.main()
        return pip, handoff

    def test_retained_cache_uses_public_service_and_preserves_private_files(self):
        self.vendor.mkdir()
        (self.vendor / '.ready').write_text(FINGERPRINT)
        (self.root / 'service.py').write_text('raise RuntimeError("old service")')
        (self.root / 'requirements.txt').write_text('stale-requirements==0')
        before = {file: (file.read_bytes(), file.stat().st_mtime_ns)
                  for file in (self.converter, self.credentials, self.token)}

        pip, handoff = self.launch(env={'ADI_PRIVATE_PAYLOAD': 'stale-payload'})

        pip.assert_not_called()
        self.assertEqual(handoff.call_count, 1)
        executable, command, env = handoff.call_args.args
        self.assertEqual(executable, sys.executable)
        self.assertEqual(command, [sys.executable, str(PACKAGE / 'service.py')])
        self.assertEqual(env['PYTHONPATH'], str(self.vendor))
        self.assertEqual(env['PYTHONDONTWRITEBYTECODE'], '1')
        self.assertEqual(env['ADI_SKILL_DIR'], str(self.skill))
        self.assertEqual(env['ADI_TOKEN_FILE'], str(self.token))
        self.assertEqual(env['ADI_DATA_DIR'], str(self.root / 'data'))
        self.assertNotIn('ADI_PRIVATE_PAYLOAD', env)
        for file, (data, mtime) in before.items():
            self.assertEqual(file.read_bytes(), data)
            self.assertEqual(file.stat().st_mtime_ns, mtime)

    def test_missing_private_file_fails_before_state_or_install(self):
        for file in (self.converter, self.credentials, self.token):
            with self.subTest(file=file.name):
                original = file.read_bytes()
                file.unlink()
                with patch.dict(os.environ, {'ADI_RUNTIME_DIR': str(self.root)}, clear=True):
                    with patch.object(self.start.subprocess, 'run') as pip:
                        with patch.object(self.start.os, 'execve') as handoff:
                            with self.assertRaisesRegex(SystemExit, file.name):
                                self.start.main()
                pip.assert_not_called()
                handoff.assert_not_called()
                self.assertFalse(self.vendor.exists())
                self.assertFalse((self.root / 'data').exists())
                file.write_bytes(original)

    def test_command_rejects_blank_token_without_exposing_private_data(self):
        self.token.write_text(' \n ')
        completed = subprocess.run([sys.executable, str(self.launcher)], capture_output=True,
                                   text=True, env={'ADI_RUNTIME_DIR': str(self.root)}, timeout=5)

        self.assertNotEqual(completed.returncode, 0)
        self.assertIn('ADI_TOKEN_FILE', completed.stderr)
        self.assertNotIn('credential fixture', completed.stderr)
        self.assertEqual(completed.stdout, '')
        self.assertFalse(self.vendor.exists())

    def test_short_or_unsafe_token_cannot_install_dependencies_or_launch_service(self):
        sensitive = b'fixture-sensitive-marker-000000000000'
        for value in (b'x', sensitive + b'\nsecond-line', sensitive + b'\x7f', sensitive + 'é'.encode()):
            with self.subTest(value_length=len(value)):
                self.token.write_bytes(value + b'\n')
                with (patch.dict(os.environ, {'ADI_RUNTIME_DIR': str(self.root)}, clear=True),
                      patch.object(self.start.subprocess, 'run') as pip,
                      patch.object(self.start.os, 'execve') as handoff):
                    with self.assertRaisesRegex(SystemExit, '32 visible ASCII characters') as error:
                        self.start.main()
                pip.assert_not_called()
                handoff.assert_not_called()
                self.assertFalse((self.root / 'data').exists())
                self.assertNotIn(sensitive.decode(), str(error.exception))

    def test_service_private_startup_errors_do_not_print_credential_source_or_values(self):
        secret_fixture = 'fixture-private-credential-source-marker'
        self.converter.write_text('class AzureClient:\n'
                                  '    def __init__(self, endpoint, key):\n'
                                  '        raise RuntimeError(key)\n')
        data = self.root / 'data'
        fixture_cases = {
            'syntax': f'AZURE_API_KEY = "{secret_fixture}" unexpected\n',
            'client': f'AZURE_ENDPOINT = "fixture"\nAZURE_API_KEY = "{secret_fixture}"\n',
            'warning': f'AZURE_ENDPOINT = "fixture"\nAZURE_API_KEY = "{secret_fixture}\\q"\n',
        }
        for case, source in fixture_cases.items():
            with self.subTest(case=case):
                self.credentials.write_text(source)
                result = subprocess.run([sys.executable, str(PACKAGE / 'service.py')],
                                        capture_output=True, text=True, timeout=5, env={
                    'ADI_SKILL_DIR': str(self.skill), 'ADI_TOKEN_FILE': str(self.token),
                    'ADI_DATA_DIR': str(data), 'PYTHONDONTWRITEBYTECODE': '1',
                })

                self.assertEqual(result.returncode, 1)
                self.assertEqual(result.stdout, '')
                self.assertNotIn(secret_fixture, result.stderr)
                self.assertEqual(result.stderr, 'OCR private converter or Azure credentials could not be initialized.\n')
                self.assertFalse(data.exists())

    def test_configured_private_paths_and_data_are_forwarded(self):
        self.vendor.mkdir()
        (self.vendor / '.ready').write_text(FINGERPRINT)
        skill = self.skill.rename(self.root / 'external-skill')
        token = self.token.rename(self.root / 'external-token')
        data = self.root / 'existing-data'
        data.mkdir()
        ledger = data / 'ledger.sqlite'
        ledger.write_bytes(b'preserved fixture')

        pip, handoff = self.launch(env={
            'ADI_SKILL_DIR': str(skill), 'ADI_TOKEN_FILE': str(token), 'ADI_DATA_DIR': str(data),
            'PORT': '9000',
        })

        pip.assert_not_called()
        env = handoff.call_args.args[2]
        self.assertEqual(env['ADI_SKILL_DIR'], str(skill))
        self.assertEqual(env['ADI_TOKEN_FILE'], str(token))
        self.assertEqual(env['ADI_DATA_DIR'], str(data))
        self.assertEqual(env['PORT'], '9000')
        self.assertEqual(ledger.read_bytes(), b'preserved fixture')

    def test_incomplete_vendor_is_replaced_and_next_launch_reuses_it(self):
        self.vendor.mkdir()
        (self.vendor / '.ready').write_text('wrong fingerprint')
        (self.vendor / 'obsolete.py').touch()

        def install(command, **options):
            self.assertEqual(command[:5], [sys.executable, '-m', 'pip', '--isolated', 'install'])
            self.assertEqual(Path(command[command.index('-r') + 1]), REQUIREMENTS)
            self.assertNotIn('ADI_PRIVATE_PAYLOAD', options['env'])
            target = Path(command[command.index('--target') + 1])
            self.assertEqual(target.parent, self.root)
            (target / 'public_dependency.py').touch()

        pip, handoff = self.launch(env={'ADI_PRIVATE_PAYLOAD': 'stale-payload'}, install=install)

        self.assertEqual(pip.call_count, 1)
        self.assertEqual(handoff.call_args.args[2]['PYTHONPATH'], str(self.vendor))
        self.assertTrue((self.vendor / 'public_dependency.py').is_file())
        self.assertFalse((self.vendor / 'obsolete.py').exists())
        self.assertEqual((self.vendor / '.ready').read_text(), FINGERPRINT)
        self.launch()[0].assert_not_called()

    def test_failed_install_does_not_publish_ready_vendor_or_start_service(self):
        def fail(command, **options):
            target = Path(command[command.index('--target') + 1])
            (target / 'partial.py').touch()
            raise subprocess.CalledProcessError(1, command, stderr='fixture-private-index')

        with patch.dict(os.environ, {'ADI_RUNTIME_DIR': str(self.root)}, clear=True):
            with patch.object(self.start.subprocess, 'run', side_effect=fail):
                with patch.object(self.start.os, 'execve') as handoff:
                    with self.assertRaisesRegex(SystemExit, 'pinned OCR dependencies') as error:
                        self.start.main()

        handoff.assert_not_called()
        self.assertNotIn('fixture-private-index', str(error.exception))
        self.assertFalse(self.vendor.exists())
        self.assertEqual(list(self.root.glob('vendor-*.install-*')), [])


if __name__ == '__main__':
    unittest.main()
