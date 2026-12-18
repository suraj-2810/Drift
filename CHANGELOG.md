# Changelog

## Unreleased

- Reconstructed three release snapshots and recorded the original [ZIP checksums](docs/releases/SHA256SUMS).
- Separated editable web sources from packaged resources. The first repository build reproduces the 1.2 resource files byte for byte.
- Added checks for old preferences and storage paths, simulated Wine and UI tests, a macOS build job and issue templates.

## [1.2](docs/releases/v1.2.md) · 17 December 2026

- Added local Checkup to the Library and Quick Start.
- Added optional frame limits, MetalFX upscaling and Metal HUD settings for individual bottles.
- Reduced library rescans from 15 to 6 in the simulated launch sequence.
- Kept incomplete Wine downloads across transient server errors and improved pause handling.

## [1.1](docs/releases/v1.1.md) · 16 December 2026

- Embedded the library and assets into one offline document after reports of a blank window.
- Added a native startup fallback and a readiness check before revealing the Library.

## [1.0](docs/releases/v1.0.md) · 16 December 2026

- Introduced the Apple silicon launcher, separate Windows drives, Wine setup, Steam and EXE shortcuts.
