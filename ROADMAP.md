# Roadmap

These are proposals. Link an issue and its pull request here when work starts. Move completed items to the changelog when released.

## Next milestone · reliable upgrades

- [ ] **Library backup and restore.** Export bottle IDs, shortcuts and settings. Validate an import before changing live data. Test with a second Mac account.
- [ ] **Versioned migrations.** Read an old library fixture, migrate it twice and confirm the second pass changes nothing. Retain a rollback copy.
- [ ] **Wine version selection.** Record the engine selected per bottle and retain a previous version. Test a restore on a copy of the bottle.
- [x] **Storage management in the 1.3 preview.** Show how much disk space belongs to each engine, bottle and download. Clearly identify which operations affect game saves.

## Later

- [ ] Discover games on external Steam drives without duplicating shortcuts. Handle missing drives and reconnects.
- [ ] Build a compatibility table with app or game version, macOS version, chip, Wine version, graphics settings, observed result and test date.
- [ ] Verify more releases on physical Apple silicon Macs, including controllers, sleep and resume, co-op, and frame timing.
