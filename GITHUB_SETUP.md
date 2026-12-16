# Tickets OK — GitHub Branch and Pull Request Workflow

The Tickets OK repository already exists at `https://github.com/semaryamr51-prog/TicketsOK`. The initial shared foundation and the separate Organizer/Attendee applications are part of that repository. **Do not recreate the repository, overwrite the existing history or force-push.**

## Existing branches

| Member / purpose | Branch |
|---|---|
| M1 shared foundation | `feature/m1-foundation` |
| M2 organizer and QR | `feature/m2-organizer` |
| M3 event discovery backend | `feature/m3-attendee` |
| M4 booking/check-in backend | `feature/m4-booking` |
| M5 feedback and AI | `feature/m5-feedback-ai` |
| Reviewed frontend changes | `frontend-integration` |
| Reviewed cross-module merge | `integration` |
| Approved release baseline | `main` |

M4 used `feature/m4-booking` for the booking backend and `feature/m4-booking-qr` for the booking and QR frontend. See the [team handoff](docs/TEAM_START.md) for module ownership.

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

- Open backend PRs from the member's feature branch into `integration`. Review frontend changes in `frontend-integration` and open a PR from there into `integration`.
- Describe changed APIs, affected modules, tests and any contract differences. Ask another team member to review before merging.
- M1 coordinates shared-model updates and integration. Resolve incompatible changes with the affected owners before merging.
- Each member documents their [assigned APIs](README.md#api-documentation) in Postman. M1 covers authentication and JWT conventions. M2 documents events, ticket types and QR, coordinates reviews of the collections and consolidates them on `api-documentation` based on `integration`.
- Verify backend contracts before integrating dependent screens. Require passing tests and both frontend builds in CI before promotion.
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
