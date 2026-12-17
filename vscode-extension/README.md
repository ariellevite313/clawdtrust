# ClawdTrust for VS Code

Security flaws underlined **while you code**, explained in plain words, with the fix.
Everything runs **inside your editor**: your code is never sent anywhere.

## What it finds

- Hard-coded secrets (API keys, tokens, private keys)
- User data reaching dangerous functions: SQL, NoSQL, shell commands, files, SSRF, XSS, templates
- Access control and payment logic mistakes
- Game cheats (Unity, Unreal, Godot, Roblox) and smart contract pitfalls (Solidity, Solana/Anchor)
- **Post-quantum exposure**: RSA / elliptic-curve crypto that quantum computers will break
- Vulnerable dependencies and risky licenses (whole-project scan)
- Dead code you can delete

## One-click fixes

When ClawdTrust knows a safe fix (secret → environment variable, parameterized SQL, `textContent`
instead of `innerHTML`, TLS verification back on, `yaml.safe_load`, dependency upgrade…), press
**Ctrl+.** (⌘. on Mac) on the underlined line and choose *ClawdTrust: apply the fix*.
Command **ClawdTrust: Apply safe fixes in this file** applies them all at once.

## Commands

| Command | What it does |
|---|---|
| ClawdTrust: Scan this file | Analyse the open file |
| ClawdTrust: Scan the whole project | Data-flow across files, dependencies (OSV.dev), licenses |
| ClawdTrust: Apply safe fixes in this file | Applies every safe automatic fix |
| ClawdTrust: Clear alerts | Removes ClawdTrust alerts |

The shield in the status bar shows the score of the current file; click it to scan the project.

## Settings

`clawdtrust.scanOnSave`, `clawdtrust.scanOnOpen`, `clawdtrust.minimumSeverity`,
`clawdtrust.showQuality`, `clawdtrust.offline`.

---

**FR -** ClawdTrust souligne les failles pendant que tu codes, explique chaque problème
simplement et propose le correctif en un clic (Ctrl+.). Tout tourne dans l'éditeur.
