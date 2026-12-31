#!/bin/bash
# Copy the shared folder's app into the GitHub repo and push it to main. Vercel then updates the public site.
set -euo pipefail
SRC=/mnt/project-files/universe-journey; REPO=/home/user/outward
[ -d "$REPO/.git" ] || (cd / && git clone -q --depth 1 https://github.com/pinheirojose/outward "$REPO")
cd "$REPO"
[ -z "$(git status --porcelain)" ] || { echo "the clone has uncommitted changes, stopping"; git status --short; exit 1; }
git checkout -q main; git pull -q --ff-only origin main
for f in index.html style.css app.js data.js data.pt.js; do
  cmp -s "$SRC/$f" "$f" || echo "note: $f differs from the shared folder; only pictures are pushed"
done
cp -r "$SRC/pod/." pod/
git add pod
git diff --cached --quiet && { echo "already up to date"; exit 0; }
git diff --cached --name-status
git commit -q -m "${1:-Add new NASA pictures of the day}"
git push -q origin main; echo "pushed $(git rev-parse --short HEAD)"
