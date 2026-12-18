"""Verify the same identity and data layout used by the released Drift bottles."""
from pathlib import Path
import base64
import hashlib
import plistlib
import re
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
def run(*args):
    subprocess.run(args, cwd=root, check=True)

run(sys.executable, "tools/pack.py")
run("zsh", "-n", "Build.command")
run("zsh", "-n", "tests/test_mac.zsh")
run("zsh", "-n", "tools/package.zsh")
run("zsh", "-n", "tools/Rebuild.command")
run("zsh", "-n", "App/engine.zsh")
run("zsh", "-n", "App/storage.zsh")
run("node", "--check", "Web/app.js")
run("node", "--check", "Web/storage.js")
run("node", "--check", "tests/ui.cjs")
meta = plistlib.loads((root / "App/Info.plist").read_bytes())
assert meta["CFBundleIdentifier"] == "local.drift.gamelauncher"
native = (root / "Source/Drift.m").read_text()
assert 'stringForKey:@"library"' in native and 'forKey:@"library"' in native
engine = (root / "App/engine.zsh").read_text()
for value in ('base="$HOME/Library/Application Support/Drift"', 'prefix="$base/Bottles/$bottle"', 'engines="$base/Engines"'):
    assert value in engine, "Document and test a data migration before changing " + value
document = (root / "build/Resources/index.html").read_text()
for tag in ("script", "style"):
    content, = re.findall(f"<{tag}>(.*?)</{tag}>", document, re.S)
    expected = base64.b64encode(hashlib.sha256(content.encode()).digest()).decode()
    assert f"{tag}-src 'sha256-{expected}'" in document
version = "Drift " + meta["CFBundleShortVersionString"]
assert version in native and version in document
assert "loadHTMLString:" in native and "startupError" in document
assert not re.search(r'<(?:img|script|link)\b[^>]*(?:src|href)="https?://',document)
print(version, "package, compatibility and syntax checks passed.")
