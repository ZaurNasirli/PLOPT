# Project skills (UI design)

Copied from public GitHub repositories on 2026-11-25 and read before installing.

| Skill | Source | License | Changes |
|---|---|---|---|
| frontend-design | anthropics/skills (skills/frontend-design) | Apache-2.0 (LICENSE.txt) | none |
| ui-ux-pro-max | nextlevelbuilder/ui-ux-pro-max-skill (.claude/skills/ui-ux-pro-max) | MIT | script paths made project-relative; tests removed |
| refactoring-ui | edisonmbli/refactoring-ui-skill (skills/refactoring-ui) | MIT (see ATTRIBUTION.md) | none |
| graphify | Graphify-Labs/graphify (graphify/skill.md + skills/claude/references) | see LICENSE | copied as SKILL.md; CLI `graphifyy` installed with `uv tool install graphifyy` (not part of the repo); the installer's hooks in .claude/settings.json were not kept |
| oil-ui | oil-oil/oil-ui | MIT | removed remote update check (it could self-update via `npx`), its pre-approved commands, and the paid oiloil image service |

Scripts use only the Python standard library / Node built-ins; `oil-ui/scripts/curate-media.mjs` can download public-domain images from museum APIs when asked.

## Project automation (.claude/)

- `settings.json` + `hooks/`: type check after every .ts/.tsx edit (`typecheck.mjs`, first run ~20 s, then ~5 s); confirmation before editing `.env*`, lock files and `_rota_import/` (`protect-files.mjs`).
- `.mcp.json` (repo root): Playwright MCP (headless browser), started with `npx`.
- Skills: `release-check` (run by hand before pushing), `project-conventions` (background rules for Claude).
- Agents: `routing-reviewer`, `i18n-checker`.
