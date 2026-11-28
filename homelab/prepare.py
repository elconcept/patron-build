#!/usr/bin/env python3
"""Prepare a public source checkout without runtime configuration."""
import json
import subprocess
import sys
from pathlib import Path

target = json.loads(sys.argv[1])
root = Path.cwd().resolve()
context = (root / target["context"]).resolve()
if context == root or not context.is_relative_to(root):
    raise SystemExit("A separate Docker context is required")
if not (root / target["file"]).is_file():
    raise SystemExit("The selected source has no Dockerfile")
repo = "source" if target["repository"] else "."
revision = subprocess.check_output(["git", "-C", repo, "rev-parse", "HEAD"], text=True).strip()
if target["repository"]:
    ignore = context / ".dockerignore"
    text = ignore.read_text() if ignore.exists() else ""
    ignore.write_text(text.rstrip() + "\n**/.git\n**/.env\n**/.env.*\n**/.cf-service-token\n**/secrets.json\n**/credentials.json\n**/.venv\n**/node_modules\n**/__pycache__\n")
print(revision)
