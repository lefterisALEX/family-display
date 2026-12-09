# Agent Instructions

## Git Workflow (REQUIRED)

**Never commit or push directly to `main`.** For every change:

1. Create a git worktree for the work, e.g.:
   ```bash
   git worktree add .worktree/<slug> -b <type>/<slug>
   ```
   Do the work inside that worktree (the repo ignores `.worktree/`).
2. Commit on the branch, push it, and open a PR with `gh pr create`.
3. Merge the PR into `main` (via `gh pr merge`), then clean up the worktree/branch.

Release builds are triggered by pushing to `main` or pushing a `v*` tag.

## Non-Interactive Shell Commands

**ALWAYS use non-interactive flags** with file operations to avoid hanging on confirmation prompts.

Shell commands like `cp`, `mv`, and `rm` may be aliased to include `-i` (interactive) mode on some systems, causing the agent to hang indefinitely waiting for y/n input.

**Use these forms instead:**
```bash
# Force overwrite without prompting
cp -f source dest           # NOT: cp source dest
mv -f source dest           # NOT: mv source dest
rm -f file                  # NOT: rm file

# For recursive operations
rm -rf directory            # NOT: rm -r directory
cp -rf source dest          # NOT: cp -r source dest
```

**Other commands that may prompt:**
- `scp` - use `-o BatchMode=yes` for non-interactive
- `ssh` - use `-o BatchMode=yes` to fail instead of prompting
- `apt-get` - use `-y` flag
- `brew` - use `HOMEBREW_NO_AUTO_UPDATE=1` env var
