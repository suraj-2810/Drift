# Contributing to Drift

## A normal change

Start from the repository root. Pull the current branch before making a new branch.

```sh
git switch main
git pull --ff-only
git switch -c fix/library-refresh
```

Edit the relevant files. Review the diff, stage only the intended files and give the commit a descriptive message. For example, after changing the Library and changelog, run

```sh
python3 tests/check.py
git add Web/app.js CHANGELOG.md
git diff --cached
git commit -m "Refresh the selected bottle after Steam exits"
git push -u origin HEAD
```

Open a pull request and link its issue. Describe any impact on existing bottles. Use a separate branch for unrelated work. When working with a coding assistant, give it the repository URL and branch, and ask it to open a pull request with tests.

## Verification

The quick checks need Python 3, Node.js and zsh. The isolated dispatcher fixture uses Linux tool conventions and simulates Wine, macOS and Steam. Run it on Linux or through GitHub Actions. For local interface checks, run the following in the project directory.

```sh
python3 tests/check.py
npm install --no-save --ignore-scripts playwright@1.62.1
./node_modules/.bin/playwright install chromium webkit
node tests/ui.cjs
WEBKIT=1 node tests/ui.cjs
```

On Linux also run `python3 tests/test_engine.py`. The GUI tests simulate native responses. Confirm macOS behavior and real game launches on a Mac before claiming compatibility.

## Preview builds

On a clean checkout, build the native app with `/bin/zsh Build.command`, then run `/bin/zsh tools/package.zsh`. The packaging command expects exactly one local build. It verifies the app again after extracting the ZIP. On GitHub Actions the Apple silicon job also tests a disposable log in a temporary home and retains the ZIP as an artifact for 14 days.

## Release process

1. Update the display version and build number in `App/Info.plist`. Keep the window title and Library version in sync.
2. Update the changelog, setup guide, supported engine metadata and release notes. Test an upgrade from the previous release.
3. Build and verify the app on macOS. Package the tested app with its instructions and include the checksum in the release notes.
4. Create an annotated tag from the reviewed commit, push that tag and publish a GitHub Release with the tested ZIP. Never move an existing release tag.
5. Keep compiled apps and ZIPs in Releases. Review staged files before pushing. Remove private information from test reports and screenshots.

The original release tags contain the original source layout. For those tags, run their included `Build.command` to create an app from the tracked resources. The executable and signature are excluded from Git history.
