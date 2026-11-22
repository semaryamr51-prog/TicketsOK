# Add this project to an existing GitHub repository

The GitHub repository and five feature branches already exist. **Do not re-create branches or force-push.** Keep all current commits and member work intact.

## 1. Inspect the existing repository

Copy its HTTPS URL from GitHub and clone it into a new folder:

```powershell
git clone https://github.com/OWNER/REPOSITORY.git
cd REPOSITORY
git fetch origin
git branch -a
git status
```

Replace `OWNER` and `REPOSITORY` with your real values. Confirm the default branch (`main` in the commands below) and inspect existing files before copying anything.

If `main` already contains team work, do not overwrite it. Coordinate changes through a reviewed pull request.

## 2. Create an import branch from the current main

```powershell
git switch main
git pull --ff-only origin main
git switch -c chore/shared-setup
```

If `chore/shared-setup` already exists locally, choose another new import branch name; do not reset an existing branch.

## 3. Copy the project files

Copy **the contents** of `tickets-ok` from this ZIP into the cloned repository folder. The root `package.json`, `apps/`, `server/` and `docs/` should be at the repository root.

Do not copy a `.git` folder into the existing clone. Do not blindly overwrite a file another teammate edited. Compare existing files and merge changes as needed.

## 4. Review and validate

```powershell
npm install
npm test
npm run build
git status
git diff --stat
git diff --check
```

Review changed and deleted files. Check that `.env`, API keys, access tokens, and connection strings are NOT staged. The initial installation should generate `package-lock.json` if it is missing; include that lockfile in the pull request.

## 5. Push the import branch and open a pull request

```powershell
git add .
git diff --cached --stat
git commit -m "chore: add shared MongoDB and API setup"
git push -u origin chore/shared-setup
```

On GitHub, create a pull request from `chore/shared-setup` into `main`. Ask at least one teammate to review and verify that existing work remains intact. Merge only after the automated checks pass.

## 6. Update the existing five member branches

Each member updates their **own** branch after the approved import is merged to `main`:

```powershell
git fetch origin
git switch feature/m2-organizer
git merge origin/main
git push origin feature/m2-organizer
```

Replace `feature/m2-organizer` with the member's actual existing branch name. If conflicts appear, resolve them together with the relevant file owner; do not force-push or discard member commits.

If the team uses an `integration` branch, merge the updated `main` baseline into it as well, preferably through a pull request. Regular feature work should target `integration`, not `main`.

## 7. Repository checks

- Add the teammates as collaborators with the minimum permissions needed.
- Protect `main` and require pull-request reviews and successful CI checks.
- Keep credentials in local `.env` files or configured deployment secrets; never commit them.
- Confirm each member can clone the repository, install dependencies, and read the API and model contracts.

The exact repository URL and existing branch names must come from your GitHub repository, not from a sample in this document.
