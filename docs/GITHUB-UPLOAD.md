# Publication steps — only after maintainer approval

No repository has been created and no files have been uploaded. This folder is a review candidate.

1. Review `README.md`, `NOTICE.md`, the security review and the final ZIP contents. Confirm that Raichi's original code and branding can be licensed by the project owner. Read the remaining limitations.
2. Create a **new empty private repository** in your own GitHub account or organization. Recommended name: `Raichi-Launcher`. Do not initialize it with an extra README or license; those files are already provided.
3. Open a terminal in the extracted `Raichi-Launcher-GitHub` folder. Use your own approved Git identity. You may use your GitHub noreply email for privacy.

```powershell
git init -b main
git add .
git status --short
git diff --cached --stat
git diff --cached --check
```

4. Before committing, verify that `.github/`, both manifests and all four native source families are staged. No generated binaries, keys, personal data or private configuration should appear. Run `node scripts/audit-source.mjs` and review its findings.
5. Only when you explicitly approve publication, create the initial commit and add your own empty private repository's remote:

```powershell
git commit -m "Prepare initial Apache-2.0 source release"
git remote add origin https://github.com/YOUR-ACCOUNT/Raichi-Launcher.git
git push -u origin main
```

6. Check the repository license detection, README, issue templates, Actions results, secret scanning and private vulnerability reporting. Review the GitHub advisory and dependency dashboards. Keep it private until you are satisfied, then use GitHub Settings to make it public if you explicitly choose to do so.
7. Use the verified public URL in your OpenAI and Anthropic open-source applications. Submit the actual repository and the evidence-based project summary, without claiming unverified usage, activity, stars or download counts.

Official guidance: [Adding locally hosted code to GitHub](https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github), [Repository visibility](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility).
