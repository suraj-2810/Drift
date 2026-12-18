# Drift

![A pixel art sunset over a mountain lake](App/lake.png)

Drift runs Windows apps and games on Apple silicon Macs. Pin a program, open an installer, launch Windows Steam or keep different setups in separate Wine bottles. The Mac interface uses AppKit and WebKit. [MetalSharp Wine](https://github.com/metalsharp/MetalSharp-Wine) runs Windows software.

**1.3 preview · stable release 1.2** &nbsp; | &nbsp; [Setup](docs/Start-Here.txt) · [Release history](CHANGELOG.md) · [Roadmap](ROADMAP.md) · [Update guide](docs/UPDATES.md) · [Contributing](CONTRIBUTING.md)

## New in the 1.3 preview

- Run EXE or MSI files and find installed programs. Filter or search local apps and games alongside your Steam library.
- Open **Storage** for Windows drives, Steam, shared Wine, partial downloads, logs and large Program Files folders. Filter changes and normal Library launches skip this disk scan.
- Unpin shortcuts, open the Windows uninstaller, or review a component before moving it to macOS Trash. Removing the Steam folder includes games in that folder. Removing the shared Wine engine leaves Windows drives in place.
- **Checkup** also reports missing local EXEs. Read the [test scope](docs/Checkup.txt) and [cleanup instructions](docs/Start-Here.txt) before trying it.

## Get started

1. Use a Mac with Apple silicon and macOS 15 or later. For 1.3 use the Mac preview ZIP or build from this branch. The stable 1.2 ZIP is under **Releases**.
2. Extract the ZIP and open Drift. The release build is ad hoc signed and lacks Apple notarization. You can also build from source below.
3. On first use, select **Install Wine**. Drift downloads the appropriate runtime separately and verifies its archive checksum and bundle signature.
4. Select **Run EXE or MSI** for a Windows program or **Install Steam** for Steam titles. Only run software you trust. Wine applications can access files on your Mac.
5. Use **Checkup** to inspect the local setup. Press **⌘1** for native Quick Start if the Library fails to appear.

Already using Drift? Quit Windows apps, games, Steam and Drift. Replace the app and keep the existing data folder. See [updating and rollback](docs/UPDATES.md) before changing Wine versions.

## Build from source

Install Apple's Command Line Tools and Python 3. From the repository root on an Apple silicon Mac, run

```sh
/bin/zsh Build.command
```

The build creates a separate `Local-build.*` directory, signs the app locally and verifies it. It leaves your existing Windows data alone. Building does not download Wine.

| Path | Purpose |
| --- | --- |
| `Source/Drift.m` | Native window, Quick Start, WebKit bridge and preferences |
| `Source/Trash.h` | Native component checks and macOS Trash operations |
| `App/` | Bundle metadata, artwork and the Wine command dispatcher |
| `Web/` | Editable HTML, CSS and JavaScript |
| `tools/pack.py` | Embeds the artwork and computes content hashes for the offline Library |
| `tests/` | Compatibility checks and simulated launcher tests |
| `docs/releases/` | Release notes and original archive checksums |

## Track development

Open an issue for a reproducible bug or a proposed feature. Use a branch and a pull request for each change. The checks run on pushes to `main` and pull requests. The release tags `v1.0`, `v1.1` and `v1.2` preserve the source from the original distribution ZIPs. They are reconstructed snapshots. The history begins with those imports.

The [1.3 test report](docs/Checkup.txt) and [1.2 archive](docs/releases/1.2-checkup.txt) distinguish launcher tests from real gameplay. This project does not distribute games, Wine, Steam accounts, personal logs or saves. Compatibility depends on the software, runtime and hardware.
