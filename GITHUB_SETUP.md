# Tickets OK — GitHub Branch and Pull Request Workflow

The Tickets OK repository already exists at `https://github.com/semaryamr51-prog/TicketsOK`. The initial shared foundation and the separate Organizer/Attendee applications are part of that repository. **Do not recreate the repository, overwrite the existing history or force-push.**

## Existing branches

| Member / purpose | Branch |
|---|---|
| M1 shared foundation | `feature/m1-foundation` |
| M2 organizer and QR | `feature/m2-organizer` |
| M3 attendee discovery and booking UI | `feature/m3-attendee` |
| M4 booking/check-in backend | `feature/m4-booking` |
| M5 feedback and AI | `feature/m5-feedback-ai` |
| Reviewed cross-module merge | `integration` |
| Approved release baseline | `main` |

The actual M4 branch on GitHub is `feature/m4-booking`; keep that name even though historical project plans used another variation. Ownership is determined by the agreed team plan, not by the branch label.

## Before starting work

From the existing local clone, inspect the branch and worktree:

```bash
git status
git fetch origin
git branch -a
```

Do not change branches with unreviewed local changes unless Git confirms it can preserve them safely. Never use `git reset --hard` or `git restore` to solve a branch issue without first safeguarding changes.

## Work on your own feature branch

For M1, for example:

```bash
git switch feature/m1-foundation
# Edit only approved M1 documentation or module files.
git status
git add docs/database-schema/ERD.md docs/TEAM_START.md
git diff --cached --stat
git commit -m "docs: synchronize shared contracts and module ownership"
git push origin feature/m1-foundation
```

Choose the actual paths you changed for each commit. Review `git diff --cached` before committing, and never stage local `.env` files or secret material.

## Pull requests and integration

- Open feature PRs with **base = `integration`** and **compare = the member's feature branch**.
- Describe changed APIs, affected modules, tests and any contract differences. Ask another team member to review before merging.
- M1 coordinates shared-model updates and backend integration. M1 documents Auth APIs, M2 documents Events/Ticket Types/QR and coordinates documentation, M3 documents Discovery APIs, M4 documents Booking/Check-in APIs, and M5 documents Feedback/AI APIs. Resolve incompatible changes with the affected owners before integration.
- Complete and test all members' backend modules first. Then build and integrate Phase 2 frontend modules.
- After full end-to-end QA and documentation review, the team merges the approved `integration` release into `main` and M1 coordinates deployment.

## Synchronize local branches after an approved merge

```bash
git fetch origin
# On a clean working tree:
git switch integration
git pull --ff-only origin integration
```

For personal feature branches, coordinate bringing in the updated baseline with teammates; do not automatically rewrite other members' history. Do not remove the feature branches while team development is active.

## Security and deliverables

Keep secrets out of commits. Maintain the GitHub codebase, database schema diagram, documented APIs and truthful contribution history required by the course. Each member must be able to explain the code they submitted.
