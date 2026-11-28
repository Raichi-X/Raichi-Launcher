# Security policy

## Supported versions

Raichi is in preview. The maintainers will prioritize security fixes in the current development branch. Older previews are not supported security releases.

## Report a vulnerability privately

Use GitHub's private vulnerability reporting (Security → Report a vulnerability) once it is enabled on the published repository. Please do not publish exploit details, credentials, private game data or logs in a public issue. If private reporting is unavailable, ask for a private contact through a general issue without disclosing details.

Include the affected version or commit, a concise description of the impact, sanitized reproduction context and any proposed mitigation. The maintainer should acknowledge a report, reproduce it in an isolated test environment, and arrange a coordinated disclosure. No response-time guarantee is made during preview.

## Deployment and privacy

- The repository has blank service configuration. Use your own approved application registrations and provider credentials and store them outside Git. Signing keys and service secrets belong in a secret manager.
- The development build has a separate data directory. Test with a disposable profile; review any diagnostic report before sharing.
- Treat third-party mods, shaders, external integrations and native tools as executable untrusted content. Install from trusted sources and review checksums and author permissions. Never disable antivirus as a prerequisite.
- Do not use local/offline identities to circumvent game entitlements or server authentication. Minecraft ownership and service policies still apply.
- AI models and runtime executables are deliberately not included in source. Review their upstream licenses and verify their artifact hashes before opting in.

See [publication review](docs/PUBLICATION-REVIEW.md) for the scope and limitations of the first source-export audit. It is not a penetration-test certification.
