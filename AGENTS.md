## Agent skills

### Issue tracker

Issues and specs live as markdown files under `.scratch/<feature-slug>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Five canonical triage roles are used as-is: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Design system

Before restyling a screen, read `design-system/pinduoduo/MASTER.md` and the
matching page file under `design-system/pinduoduo/pages/`. Page rules override
the master. Tokens live in `src/app/tokens.css`, shared primitives in
`src/app/primitives.css`; update both files and the design-system page in the
same change when a token or pattern moves.
