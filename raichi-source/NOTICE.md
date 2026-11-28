# Raichi Launcher — third-party notices

Copyright 2026 Raichi Launcher contributors.

The original Raichi implementation is Apache-2.0. Third-party code, fonts and artwork are not relicensed by this notice. Their original license terms remain in force.

| Component | License / handling |
| --- | --- |
| React and React DOM | MIT, installed from the locked dependency manifest. License text in `raichi-source/public/licenses/react-MIT.txt`. |
| Lucide icons / Lucide React | ISC, including native icon assets. Notices in `raichi-source/public/licenses/` and native icon folders. |
| Microsoft Fluent UI System Icons | MIT; native icons retain their included license and provenance. |
| Inter, DM Sans, Poppins, Fira Sans, Barlow, IBM Plex Sans Condensed, Geist | SIL Open Font License 1.1. Unmodified font files and respective license notices are included. The heading Geist file in this export uses the pinned upstream distribution, not an extracted vendor-launcher file. |
| skinview3d 3.4.2 and its bundled dependencies | MIT family components; fetched by pnpm and copied from the exact published package at build time. See `raichi-source/public/skinviewer/NOTICE.txt` and dependency notices. |
| Electron, Vite, esbuild, TypeScript, electron-builder | Separately licensed build/runtime dependencies (MIT/Apache-2.0 and other transitive terms). Installed from `pnpm-lock.yaml`; their binary output is excluded from source. |
| Fabric Loader, Fabric API, Fabric Loom, Yarn, Mixin/MixinExtras, Gradle | Upstream build/game mod dependencies, downloaded using the build definitions. Review their per-project license and distribution obligations before publishing any compiled client. |
| Authlib Injector | Optional external AGPL-3.0-or-later agent with the upstream stated exception, downloaded separately by opt-in skin resolver logic. Its binary/source is not present and is not relicensed. See <https://github.com/yushijinhun/authlib-injector>. |
| llama.cpp and Qwen2.5 GGUF models | Optional upstream MIT engine and Apache-2.0 model distributions, separately provisioned and checked by the companion runtime. No engine binary/model is included in this source snapshot. |
| Minecraft, Loom's game inputs and official artwork | Proprietary Mojang/Microsoft assets; no game JAR, unmodified mapping distribution or game-derived visual asset is included. Vanilla rendering APIs are referenced for runtime integration. Obtain game dependencies from their official sources under their applicable terms. |

The source contains original Raichi branding and replacement preview illustrations. Vendor launchers were used as design references; their proprietary binaries, account data, extracted artwork, endpoints and commerce assets are excluded. See [Minecraft usage guidelines](https://www.minecraft.net/en-us/usage-guidelines) and [EULA](https://www.minecraft.net/en-us/eula).

The maintainer must confirm ownership of the project's original code and branding before publication. License compatibility of any optional external deployment, redistributed binary or newly added dependency needs review for that specific release.
