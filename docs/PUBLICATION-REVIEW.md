# Publication review — 28 November 2026

## Source provenance

The source snapshot was prepared from the active `raichi-source` project (package version `2.0.0-preview.94`) and its four neighboring maintained native projects. The original Preview 94 `app.asar` SHA-256 was `3e705ae5558673514d9ef6b07b145cef54bcaa78b4928021dbc1cd3c7b8a552a`. The embedded version was `2.0.0-preview.94`; `dist-electron/main.cjs`, `dist-electron/preload.cjs` and `dist/index.html` in the original active build output were byte-identical to the embedded files in that exact artifact. This supports the link from the development project to the preview. It does not prove a historical source commit hash; the repository is being initialized from a working tree, not invented commit history.

Preview 93 was documented as the previous installed/verified public-test build. Preview 94's packaging and startup receipts predate this export; the source also contains newer native compatibility work from 22–23 November. The public snapshot includes explicit privacy, license and dependency changes and is not intended to reproduce the old private-preview byte hash.

## Sanitization and security

- Copied original frontend, backend, native and worker sources into a separate directory. Generated releases, native JARs, game files, model weights, executable tools, dependency trees, caches and private-machine deployment scripts were excluded. No original project file was deleted or overwritten.
- Cleared the default Microsoft application ID and both service origins. The optional worker has no deployed database ID, tokens, secrets or private signing keys. The native server bridge now requires an explicitly supplied host instead of a personal-server default.
- Kept account and key-storage implementation, not personal vaults. The Electron main/preload uses context isolation, sandboxing, disabled Node integration in the renderer, navigation denial and sender-frame/URL checks. Content installation and profile operations retain their existing checksum, path, and transaction guards. These controls were reviewed in source, not subjected to an exhaustive penetration test.
- Excluded official Minecraft update artwork, panorama images and vanilla default skin texture; generated original neutral replacements. Removed the heading font copy sourced from a vendor-launcher archive and reused the pinned upstream OFL font. The original assets in the private tree remain untouched.
- Removed the vendored browser bundle from the source archive; the build obtains the exact official skinview3d distribution and checks its expected SHA-256, with third-party licenses preserved. The default artifact registry is empty because the compiled JARs are deliberately excluded. Historical exact metadata is in `preview-94-client-registry.json`.
- A local static scan checks credential-shaped strings, private-key blocks, embedded URL credentials, personal paths and emails, unintended binaries and suspicious credential literals. Synthetic negative-test values were reviewed; the exported scan reported no findings. It does not validate every possible secret format or private data hidden in arbitrary encoded content.
- Initial dependency audit found 19 advisories (8 high, 9 moderate, 2 low) in the old preview dependency lock. The exported lock now uses Electron 44.9.1, electron-builder 26.18.0, patched undici and fast-uri, and patched minimatch in the relevant transitive paths. The subsequent audit reported **0 known advisories**. Build-script approvals are explicit; unused Squirrel setup remains denied. Four deprecated transitive packages are still reported by installation; track upstream updates.

## Licensing

The repository root includes the authoritative Apache License 2.0 text, and [NOTICE.md](../NOTICE.md) identifies separate licenses. The installed npm metadata inventory in `npm-license-inventory.json` covers 301 packages matched to the final Windows lockfile; it includes license families MIT, ISC, Apache-2.0, BSD, BlueOak, MPL, Python, WTFPL and alternatives. Toolchain/transitive licenses remain their own licenses. The Minecraft runtime and optional external agents/models are not bundled, and downloaded mod assets are not relicensed. The maintainer still needs to confirm the rights to Raichi's own branding and contributions; this review is not a legal opinion.

## Independent validation

- Fresh public dependency resolution and installation: passed. Pinned npm lock and explicit install scripts.
- TypeScript check, frontend production build, Electron main/preload compilation: passed. Vite warns about one relatively large bundle chunk; performance optimization remains open.
- Production preload/main contract: passed; 264 declared actions agree and unsupported requests are rejected.
- Curated launcher regression suite: 16 of 16 programs passed. One initially failing legacy content-transfer fixture relied on the old default of no settings copy. Updated its setup to explicitly opt out of inheritance; the original production settings logic remained unchanged.
- Native 1.21.11 compilation and remap: passed, Java 21 / Gradle 9.2.1; 93 feature settings scopes indexed. The compiler reported deprecated APIs and a mapping warning. No fresh in-game feature-parity or gameplay test was run in this export.
- Windows source-preview directory packaging: succeeded and verified 4,925 archived files. Its final application archive SHA-256 was `b63343b7494e0f16f3d2e3c4e2281cb2e40b557c63366c4a831651a4873a905e`. The first visible-startup attempt initialized the renderer but the window was not visible; the explicit visible-check mode was corrected. The rebuilt package then opened a real visible, non-minimized 1282 × 721 window, passed renderer readiness, IPC, fonts, heading/logo and version checks, captured the window and exited normally. The disposable package used no native JARs or bundled AI; it did not start Minecraft. No installation on the user's existing launcher was performed.
- GitHub workflows have been authored but not run on GitHub: nothing was published, and no CI badge or remote success is claimed.

The structured verification summary is [VALIDATION.json](VALIDATION.json). Generated build artifacts, test data and desktop screenshots have been removed from the deliverable; the source programs that produced them remain where portable.

The final file counts are recorded in [EXPORT-STATS.json](EXPORT-STATS.json). `SOURCE-MANIFEST.sha256` lists the SHA-256 of every other delivered file, including hidden GitHub configuration. Git ignore rules were checked with a temporary local index; no delivered file was ignored. The archive was checked against the actual folder before delivery.

## Remaining release gates

Full Java client parity and future-version/loader coverage, real CurseForge provider-key tests, online entitlement and skin-service integration, Bedrock and Pocket Edition acceptance, a wider hardware/Windows matrix, installer and upgrade acceptance for the public source-preview package, and third-party binary redistribution review remain open. The optional native agent and external tool code should be reviewed further before enabling it with public services. The source is a preview, not a promise that all phases or all feature combinations are complete.
