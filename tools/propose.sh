set -euo pipefail
[[ "$BROWSER" =~ ^browser-v[0-9]+\.[0-9]+\.[0-9]+$ ]]
[[ "$UPSTREAM_SHA" =~ ^[0-9a-f]{40}$ ]]
git apply --index source/update.patch
grep -Fq "$UPSTREAM_SHA" NOTICE
grep -Fq "$BROWSER" NOTICE
branch="bitwarden/$BROWSER"
title="Update Bitwarden to $BROWSER"
pr=$(gh pr list --base main --head "$branch" --state all --json number,isCrossRepository --jq '[.[] | select(.isCrossRepository | not)][0].number // empty')
if [[ -n "$pr" ]]; then
  echo "Already proposed in #$pr. Re-run the failed jobs to retry."
  exit 0
fi
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
git commit -m "$title" -m "[skip ci]"
gh auth setup-git
git push origin "HEAD:refs/heads/$branch"
sha=$(git rev-parse HEAD)
echo "sha=$sha" >> "$GITHUB_OUTPUT"
url=$(gh pr create --base main --head "$branch" --title "$title" --body "Warden will merge and publish this update after verification passes.")
echo "pr=${url##*/}" >> "$GITHUB_OUTPUT"
gh api "repos/$GITHUB_REPOSITORY/statuses/$sha" -f context="Build and test" -f state=pending -f target_url="$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID"
