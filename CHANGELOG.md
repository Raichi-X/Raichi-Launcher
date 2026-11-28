# Changelog

This log describes known development milestones. It does not represent public release dates, download counts, or a complete historical Git record.

## Unreleased — open-source preparation (2026-11-28)

- Preserved Preview 94 launcher and maintained Java native source alongside build and test tooling.
- Removed generated releases, machine-specific deployment scripts, private configuration and proprietary game imagery from the public snapshot. Introduced original neutral artwork and a blank service configuration.
- Prepared source-only build instructions, dependency lock, Apache-2.0 license, contribution and security policies, CI workflow and issue forms.
- Kept native-artifact registration explicit and checksum-bound. Source-only builds do not register binary artifacts absent from the checkout.

## 2.0.0-preview.94 — development candidate (2026-11-21)

- Native game-profile handoff, expanded Playstyles performance recipes and explicit reversible RAM recommendations.
- Verified 26.2 limited HUD build and calendar-version candidate build workflow; broader parity remains unverified.
- Skin appearance transactions, native rendering work, companion motion/visibility improvements and guarded Bedrock content import.
- Packaging integrity and startup checks were completed on the prior private development candidate; final multi-instance release acceptance remains separate.

## 2.0.0-preview.93 — prior verified installed preview (2026-11-21)

- Three concurrent Java sessions and independent profile folders verified locally in the previous packaged preview.
- In-place upgrade, shortcut verification and preservation of player settings and keybinds.

Earlier previews iterated on isolated profiles, content management, HUD customization, world backups, settings inheritance, game capture and launch diagnostics. The public repository starts from the latest available development tree and does not manufacture commit history.
