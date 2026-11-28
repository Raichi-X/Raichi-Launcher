# Build and development guide

## Requirements

- Windows 10/11 x64 for the complete desktop application. Some core code is platform-independent, but the installer, game-window handling and direct Bedrock integration are Windows-specific.
- Node.js 24 and pnpm 11.25.0 (`corepack prepare pnpm@11.25.0 --activate` if Corepack is installed, or install that pnpm version via the official pnpm instructions).
- For native client builds: Java 21 and **Gradle 9.2.1**. For calendar-version clients additionally use Java 25, and for legacy gameplay verification use the Minecraft-appropriate Java 8 runtime.
- Internet access to npm, official Fabric, Gradle and Mojang repositories for first-time dependency resolution. No existing Raichi installation or private credentials are required to compile the source.

## Launcher

From the repository root in PowerShell:

```powershell
cd raichi-source
pnpm install --frozen-lockfile
pnpm build
pnpm test
pnpm exec install-electron
pnpm start
```

The build includes TypeScript validation, provenance/hash checking of the upstream skin viewer, Vite frontend compilation, production Electron main/preload bundling, and an IPC interface contract check. `pnpm test` runs a curated local regression suite. Additional historical and integration test sources are preserved in `scripts/`; these are not all part of the portable CI suite. Some require marked disposable worlds, official game files, Windows features, optional tools or an approved API key.

For renderer-only development use `pnpm dev`. The desktop build stores data in `RaichiOpenSource` by default, separate from the historical preview application's data directory. For a clean throwaway workspace set `RAICHI_PREVIEW_DATA` to an absolute **new empty** directory before starting. Do not repoint it to a personal profile.

## Native Java client

Install the official Gradle 9.2.1 distribution (`https://gradle.org/releases/`), add its `bin` directory to PATH, set `JAVA_HOME` to Java 21, then from the repository root:

```powershell
cd native-client
gradle --no-daemon remapJar
```

The remapped artifact is produced in `build/libs/`. The launcher does not automatically register an untested artifact. The source checkout intentionally starts with an empty `raichi-source/src/shared/client-builds.json`. Prior private-preview metadata is preserved for historical evidence in `docs/preview-94-client-registry.json`; do not copy it into the live registry unless the exact JARs exist and match those hashes. Review a candidate against its exact Minecraft version and loader, obtain gameplay and applicable feature-parity evidence, and use the release matrix review/staging tool. A successful build must not be relabelled as a successful runtime test.

The Gradle wrapper scripts and checksum-pinned properties are included as source references. The wrapper JAR is excluded from this source-only export. If preferred, regenerate the official wrapper using `gradle wrapper --gradle-version 9.2.1`.

### Compatibility projects

| Project | Build and scope |
| --- | --- |
| `native-client-1.21.9-candidate` | Java 21. Default Gradle config targets 1.21.10; exact properties and `build-premium-family.mjs` support reviewed adjacent release builds. The script checks mapped and remapped mixins against the game before exporting a candidate. |
| `native-client-1.16.1` | Java 21 compiler producing Java 8 classes. `gradle remapJar` builds against the default exact 1.16.1 Yarn/Loader values; `build-family.mjs` builds compatible 1.16 releases after obtaining their exact metadata. Limited HUD/settings adapter. |
| `native-client-26.3` | Java 25, `build-family.mjs` downloads/checks exact official artifacts and selects the detected GUI API shape. Current development candidate includes a limited HUD and local appearance bridge. Separate verification helper is available. |

The automatic maintainer workflow is in `raichi-source/scripts/sync-native-clients.mjs`. Run its `--plan` mode with a new absolute cache directory to discover candidates without building. For actual native builds set `RAICHI_NATIVE_LEGACY_GRADLE` (Gradle installation root), `RAICHI_NATIVE_LEGACY_GRADLE_HOME` (independent cache), `RAICHI_NATIVE_JAVA21_HOME`, `RAICHI_NATIVE_JAVA25_BIN`, and `RAICHI_NATIVE_GAME_CACHE` to your own local paths as appropriate. `RAICHI_NATIVE_JAVA8_BIN` is needed for legacy verification. Do not share these local paths in the repository. This is release-maintenance automation, not a guarantee of compatibility with future game APIs.

## Windows packaging

After the launcher builds, run `pnpm exec install-electron` from `raichi-source` to provision the pinned runtime, then `pnpm package:dir` for an unpacked development package. `pnpm package:installer` and `pnpm package:zip` are optional Windows packaging commands. Output goes under `outputs/`; use a new folder for each package. Package signing and installer acceptance must be completed before distributing binaries. The public source checkout uses a separate installer application ID and does not require AI models or native JARs to compile.

## Optional online services and companion

The default `service-config.json` is intentionally blank. `service-config.example.json` documents only public fields. Configure your own registered public Microsoft client ID, approved CurseForge access and independently deployed HTTPS service through the application, when needed. Never commit tokens or signing secrets. The Cloudflare Worker templates specify no account or database identifiers, and deployment must be explicitly initiated by the operator. See `raichi-source/skin-network-free/README.md`.

The local companion can provision the pinned upstream engine/model at runtime with explicit setup. For a release that intentionally bundles the AI runtime, review its model and engine license, use `prepare-companion-bundle.mjs` / `verify-companion-bundle.mjs`, provide `RAICHI_COMPANION_BUNDLE` and deliberately set the package's bundled-AI policy. That distribution is separate from this repository.

## Validation expectations

Use isolated new profiles, not existing Minecraft saves, and never close someone else's game for automated tests. A visual/interactive test requires a real Windows desktop and appropriate hardware. See the [publication review](docs/PUBLICATION-REVIEW.md) for exactly what was executed on this exported copy.
