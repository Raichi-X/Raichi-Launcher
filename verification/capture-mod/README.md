# Historical native verification helper

This is a test-only mod for disposable Minecraft 1.21.11 profiles. Build the primary native client first; this project compiles against its development classes. The original test paths have been replaced with explicit `raichi.verification.game` and `raichi.verification.skin` Java properties. Never install this helper in a normal gameplay profile. A test game must contain `RAICHI_DISPOSABLE_VERIFICATION` and use synthetic data. This set of older interactive harnesses is retained for maintainers and is not automatically run in CI.
