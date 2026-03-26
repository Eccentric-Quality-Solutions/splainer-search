# Code Review Report

Date: 2026-03-25

Scope:
- Reviewed the current `vanilla` branch against `main` with emphasis on behavioural regressions and packaging/runtime compatibility.
- Checked repo health with `npm test`, `npm run build`, `npm run lint`, and `npm pack --dry-run`.

What I verified:
- `npm test`: passed (`26` test files, `316` passed, `2` skipped).
- `npm run build`: passed and produced `splainer-search.js` / `splainer-search.min.js`.
- `npm run lint`: failed with `11` errors.
- `npm pack --dry-run`: succeeded, but exposed a publish-time packaging regression.

## Findings

### 1. High: the published npm package is broken for the documented/default entrypoint

Current packaging points npm consumers at [`package.json:4-5`](../package.json) (`"type": "module"`, `"main": "index.js"`), and that entrypoint immediately imports files from [`index.js:6-33`](../index.js). However, `.npmignore` still excludes [`factories`](../.npmignore), [`services`](../.npmignore), and [`values`](../.npmignore) at [`.npmignore:5-11`](../.npmignore#L5).

`npm pack --dry-run` confirmed the tarball contains `index.js` but does **not** contain those imported directories. That means `import 'splainer-search'` will resolve `index.js`, then fail at runtime because `./services/...`, `./factories/...`, and `./values/...` are missing from the published package.

Impact:
- Local tests pass because they run from the repo checkout, not from the packed artifact.
- Published installs are very likely broken for the primary package entrypoint.

Recommended fix:
- Either stop ignoring the runtime source tree, or add a strict `files` allowlist in `package.json` that includes `index.js`, `services/`, `factories/`, `values/`, and any required docs/bundles.
- Add a pack/install smoke test in CI.

### 2. High: functionality is not “essentially the same as main” for existing consumers

Compared with `main`, the distribution contract changed from an Angular/bundle-oriented package to pure ESM source:
- current [`package.json:4-5`](../package.json#L4) switches to ESM `index.js`
- current `.npmignore` still excludes [`module.js`](../.npmignore#L14)
- `main` previously shipped `splainer-search.js` as the package `main` and exposed `angular.module('o19s.splainer-search', [])`

This may be an intentional v3 break, but it is still a compatibility regression relative to `main`:
- Angular DI consumers no longer have the old module entrypoint.
- CommonJS / script-tag consumers that depended on the previous distribution shape are no longer covered.
- The new public API is also narrower than what tests import internally.

Impact:
- Even if the internal search logic is mostly preserved, downstream integrations built against `main` are not drop-in compatible.

Recommended fix:
- If full backward compatibility is a requirement, ship a compatibility entry/bundle.
- If not, document this explicitly as a breaking migration and add transition guidance plus compatibility tests for supported consumption modes.

### 3. Medium: CI misses regressions that already exist in the branch

CircleCI only runs tests and build in [`.circleci/config.yml:15-24`](../.circleci/config.yml#L15). It does not run lint or validate the packed artifact.

That matters because both problems already exist:
- `npm run lint` currently fails.
- `npm pack --dry-run` reveals a broken package layout.

Impact:
- The branch can go green in CI while still being unpublishable or shipping obviously broken quality gates.

Recommended fix:
- Add `npm run lint`.
- Add a package smoke test, for example `npm pack --dry-run` plus an install/import check from a temp directory.

### 4. Medium: the browser “entrypoint” test does not test the real public entrypoint

[`test/browser/splainer-search.browser.test.js:32-35`](../test/browser/splainer-search.browser.test.js#L32) claims to verify that the library entry loads as native ESM, but the test imports from [`test/helpers/deps.mjs:5-25`](../test/helpers/deps.mjs#L5), which re-exports internal source files directly from `services/`, `values/`, and `factories/`.

So the test suite does **not** validate:
- `index.js`
- the packed npm artifact
- the generated bundle as consumed by users

Impact:
- This is why the packaging break in Finding 1 was not detected by the passing test suite.

Recommended fix:
- Add at least one smoke test that imports from `../../index.js`.
- Add a publish-style smoke test against the packed tarball.

### 5. Medium: the repository’s own lint command is currently broken

[`package.json:46`](../package.json#L46) advertises `npm run lint`, but it fails today with 11 errors. One clear configuration/code mismatch is in [`eslint.config.mjs:93-99`](../eslint.config.mjs#L93), where `test/mock/**/*.js` is forced to `sourceType: 'script'`, while `test/mock/bigHonkinExplain.js` now contains ESM and trips a parse error. The remaining failures are ordinary committed issues such as unused vars and missing globals in tests/helpers.

Impact:
- The branch does not satisfy its own documented quality gate.
- Contributors cannot trust lint as a stable check until this is fixed.

Recommended fix:
- Fix the committed lint errors.
- Align ESLint file-mode rules with the migrated test fixture formats.

### 6. Low: the npm tarball currently includes local/internal files

`npm pack --dry-run` includes `.claude/settings.local.json` and a large amount of internal project documentation/config. This is a side effect of removing the old ignore-based publish shaping without replacing it with a `files` allowlist.

Impact:
- Unnecessary package bloat.
- Risk of leaking machine- or workflow-specific metadata into published artifacts.

Recommended fix:
- Use `package.json.files` as an explicit allowlist for published contents.

## Overall assessment

The migration preserves a lot of core runtime behaviour inside the repo: tests pass and the browser bundle builds. But as a package and as a consumer-facing replacement for `main`, it is not yet equivalent.

The most important blocker is Finding 1: in its current form, the published npm package is very likely broken. After that, the biggest gap is compatibility coverage: the test suite validates internal modules, not the actual public distribution contract.
