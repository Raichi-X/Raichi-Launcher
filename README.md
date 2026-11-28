# Raichi Launcher

An independent, open-source Minecraft launcher and in-game client for Windows, built with Electron, React, TypeScript and Java/Fabric. Raichi brings profiles, content management, local customization and a configurable HUD into one desktop application.

This is a source release based on the Preview 94 development tree, including subsequent native compatibility work. It is an **experimental preview**, not a stable release or an assertion of feature parity with other launchers. Minecraft is a trademark of Mojang AB. Raichi is not an official Minecraft product and is not approved by or associated with Mojang or Microsoft.

## What is included

| Area | Status |
| --- | --- |
| Java profile creation, isolated instances, duplicate profiles, Playstyles, settings inheritance | Implemented; preview-level validation |
| Official Minecraft version catalog, launch engine, loader installation paths, diagnostics, multiple-session management | Implemented; version/loader and hardware coverage varies |
| Modrinth browsing, compatible release planning, downloads and content management | Implemented; selected live and extensive fixture tests in the previous development tree |
| CurseForge browsing and downloads | Implemented with fixture tests; requires an approved API key for real use |
| World imports, backups and data pack controls | Implemented; some runtime combinations need further tests |
| Skin Studio, saved looks and local skin rendering | Implemented; native compatibility and optional network features remain experimental |
| Native 1.21.11 Fabric client | Premium source, 126 module definitions; feature-by-feature verification remains an ongoing task |
| Additional native client ports | Experimental: see [compatibility roadmap](ROADMAP.md) and build instructions |
| Windows Bedrock integration | Official installed-game launch and supported content import; Windows licensing applies |
| Local companion | Experimental, separately provisioned engine/model; no weights or executable in this repository |

## Quick start

Install Node.js 24 and pnpm 11.25.0. From the repository root:

```powershell
cd raichi-source
pnpm install --frozen-lockfile
pnpm build
pnpm test
pnpm exec install-electron
pnpm start
```

The source checkout deliberately has a blank client-artifact registry and blank service endpoints. It can build and open without downloading a Minecraft runtime or AI models. See [BUILD.md](BUILD.md) for native builds, Windows packaging and optional services. The application stores development data separately from existing installed Raichi releases.

## Repository layout

- `raichi-source/src/` — React UI, styles, shared contracts and domain logic.
- `raichi-source/electron/` — desktop main/preload, game launch/install, content, profiles, accounts and local services.
- `raichi-source/public/` and `raichi-source/resources/` — original public artwork, licensed fonts/icons and installer branding.
- `native-client/` — primary 1.21.11 Fabric client; `native-client-1.21.9-candidate/`, `native-client-1.16.1/`, and `native-client-26.3/` — maintained compatibility families.
- `raichi-source/scripts/` and `verification/capture-mod/` — development, test and release tooling; older integration harnesses may need explicit fixtures or Windows-specific prerequisites.
- `raichi-source/skin-network-free/` — optional, unconfigured service implementation; no deployed infrastructure or keys.

## Project policies

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Build](BUILD.md) · [Roadmap](ROADMAP.md) · [Changelog](CHANGELOG.md) · [Third-party notices](NOTICE.md) · [Publication review](docs/PUBLICATION-REVIEW.md).

Original Raichi code is licensed under [Apache License 2.0](LICENSE). Independently licensed components and assets retain their own terms. Only use Minecraft and other services under their applicable terms; no proprietary client binaries, game JARs or official game artwork are shipped here.
