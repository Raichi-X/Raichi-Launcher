# Contributing to Raichi

Thank you for helping build Raichi. Open an issue before beginning a large architectural change. For a small bug, a focused pull request is welcome.

1. Fork or clone the repository and create a topic branch.
2. Follow [BUILD.md](BUILD.md), install the locked dependencies, and run `pnpm build` and `pnpm test` from `raichi-source`.
3. Describe the behavior being changed and add meaningful tests using disposable profiles and synthetic inputs. Never use another person's game directory, credentials, or private data as a test fixture.
4. Keep patches focused. Include before/after screenshots only when they can be shared without personal data or third-party redistribution restrictions.
5. Explain which versions, loaders and Windows configurations you tested. Do not mark a native port as verified solely because it compiles.

Java native changes require a separate exact-version build and runtime check. Do not commit compiled JARs, binaries, dependency trees, personal data, or access tokens. Respect third-party licenses and document the provenance of any added assets.

By submitting a contribution, you intend to license it under Apache License 2.0 and confirm that you have the right to contribute it. This repository does not require a separate contributor license agreement at this time.
