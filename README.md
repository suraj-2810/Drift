# Drift

![A pixel art sunset over a mountain lake](App/lake.png)

Drift is an Apple silicon launcher for Windows games. Run Windows Steam, pin a local game, or keep different Windows setups in separate Wine bottles. The Mac interface uses AppKit and WebKit. [MetalSharp Wine](https://github.com/metalsharp/MetalSharp-Wine) runs Windows software.

**Current release · 1.2** &nbsp; | &nbsp; [Setup](docs/Start-Here.txt) · [Release history](CHANGELOG.md) · [Roadmap](ROADMAP.md) · [Update guide](docs/UPDATES.md) · [Contributing](CONTRIBUTING.md)

## Get started

1. Use a Mac with Apple silicon and macOS 15 or later. Open **Releases** and select the Drift Mac ZIP for 1.2. The source archives require a local build.
2. Extract the ZIP and open Drift. The release build is ad hoc signed and lacks Apple notarization. You can also build from source below.
3. On first use, select **Install Wine**. Drift downloads the appropriate runtime separately and verifies its archive checksum and bundle signature.
4. Select **Install Steam** or **Run installer**. Only run software you trust. Wine applications can access files on your Mac.
5. Use **Checkup** to inspect the local setup. Press **⌘1** for native Quick Start if the Library fails to appear.

Already using Drift? Quit games, Windows Steam and Drift. Replace the app and keep the existing data folder. See [updating and rollback](docs/UPDATES.md) before changing Wine versions.

## Build from source

Install Apple's Command Line Tools and Python 3. From the repository root on an Apple silicon Mac, run

```sh
/bin/zsh Build.command
```

The build creates a separate `Local-build.*` directory, signs the app locally and verifies it. It leaves your existing app and game data alone. Building does not download Wine.

| Path | Purpose |
| --- | --- |
| `Source/Drift.m` | Native window, Quick Start, WebKit bridge and preferences |
| `App/` | Bundle metadata, artwork and the Wine command dispatcher |
| `Web/` | Editable HTML, CSS and JavaScript |
| `tools/pack.py` | Embeds the artwork and computes content hashes for the offline Library |
| `tests/` | Compatibility checks and simulated launcher tests |
| `docs/releases/` | Release notes and original archive checksums |

## Track development

Open an issue for a reproducible bug or a proposed feature. Use a branch and a pull request for each change. The checks run on pushes to `main` and pull requests. The release tags `v1.0`, `v1.1` and `v1.2` preserve the source from the original distribution ZIPs. They are reconstructed snapshots. The history begins with those imports.

The [1.2 test report](docs/Checkup.txt) distinguishes launcher measurements from real gameplay. This project does not distribute games, Wine, Steam accounts, personal logs or saves. Compatibility depends on the game, runtime and hardware.
