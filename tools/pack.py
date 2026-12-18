"""Assemble the self-contained Drift Library for WKWebView."""
import base64
import hashlib
from pathlib import Path
import shutil
import sys

ROOT = Path(__file__).resolve().parents[1]


def encode(data):
    return base64.b64encode(data).decode("ascii")


def render():
    web, app = ROOT / "Web", ROOT / "App"
    document = (web / "index.html").read_text(encoding="utf-8")
    css = (web / "ui.css").read_text(encoding="utf-8")
    css = css.replace("@@LAKE_PNG@@", encode((app / "lake.png").read_bytes()))
    js = "\n".join((web / file).read_text(encoding="utf-8") for file in ("storage.js","app.js"))
    for label, content in [("SCRIPT", js), ("STYLE", css)]:
        if "</" + label.lower() in content.lower():
            raise ValueError("Unexpected closing tag inside " + label)
        digest = encode(hashlib.sha256(content.encode("utf-8")).digest())
        document = document.replace("@@" + label + "_SHA256@@", digest)
        document = document.replace("@@" + label + "@@", content)
    document = document.replace("@@DRIFT_PNG@@", encode((app / "drift.png").read_bytes()))
    if "@@" in document:
        raise ValueError("Unresolved template variable")
    return document.encode("utf-8")


def pack(output):
    page = render()
    output.mkdir(parents=True, exist_ok=True)
    for resource in ("engine.zsh", "storage.zsh", "lake.png", "Drift.icns"):
        shutil.copy2(ROOT / "App" / resource, output / resource)
    (output / "index.html").write_bytes(page)


if __name__ == "__main__":
    pack(Path(sys.argv[1]) if len(sys.argv) == 2 else ROOT / "build/Resources")
