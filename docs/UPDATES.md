# Keeping games across updates

The app and your Windows installations live in different places. Quit games, exit Windows Steam and quit Drift before updating. Keep the last working app until you have tested the new build.

| Item | Location or identifier |
| --- | --- |
| Managed Wine engines | `~/Library/Application Support/Drift/Engines/` |
| Windows installations | `~/Library/Application Support/Drift/Bottles/<id>/` |
| Windows drive | `drive_c` inside the bottle |
| Local logs | `~/Library/Application Support/Drift/Logs/` |
| Preferences domain | `local.drift.gamelauncher` |
| Library data | `library` in macOS user defaults |

## Before testing a migration

1. Stop all Windows processes in the bottle after saving. Make a separate backup of the Drift data folder. Back up externally stored games and saves separately.
2. Export your preferences to a private location outside the repository.

```sh
defaults export local.drift.gamelauncher "$HOME/Desktop/Drift-settings-$(date +%Y%m%d-%H%M%S).plist"
```

3. Open the new app and check that the selected bottle, shortcuts and game paths match. Test a game and a save before removing the old app.

Reopening an older launcher does not reverse a Wine prefix upgrade or a data migration. Restore the matching backup if necessary. Git tracks code changes. It cannot restore your local games or saves.

## Developer checklist

- Keep the bundle identifier, preference key, existing bottle IDs and root paths stable.
- Test old and new profiles, a missing runtime, an offline external drive and a failed migration.
- Provide an explicit migration, recovery copy and rollback instructions for any change to stored data.
- Keep personal paths, settings exports, game files and Steam logs out of every public commit and issue.
