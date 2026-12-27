set -euo pipefail
[[ "$BROWSER" =~ ^browser-v[0-9]+\.[0-9]+\.[0-9]+$ ]]
previous=$(gh api "repos/$GITHUB_REPOSITORY/releases/latest" --jq .tag_name)
[[ "$previous" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]
version="${previous%.*}.$((${previous##*.} + 1))"
[[ "$version" == "$VERSION" ]]
gh release download "$previous" --pattern Warden-Chrome.zip --dir previous
for dir in previous bundle; do
  unzip -p "$dir/Warden-Chrome.zip" manifest.json > "$dir/manifest.json"
  jq -eS 'del(.version)' "$dir/manifest.json" > "$dir/scope.json"
done
diff -u previous/scope.json bundle/scope.json
[[ "$(jq -r .version bundle/manifest.json)" == "${BROWSER#browser-v}" ]]
(cd bundle && sha256sum Warden-Chrome.zip > SHA256SUMS.txt)
if [[ "$VERIFY" == true ]]; then exit 0; fi
[[ "$VERIFY" == false && "$GITHUB_REF" == refs/heads/main ]]
[[ "$(git rev-parse HEAD)" == "$GITHUB_SHA" ]]
minimum=$(jq -er '.minimum_chrome_version | split(".")[0]' bundle/manifest.json)
ref="refs/tags/$version"
remote=$(git ls-remote origin "$ref" | cut -f1)
main=$(git ls-remote origin refs/heads/main | cut -f1)
sha=${CANDIDATE:-$GITHUB_SHA}
if [[ -n "$remote" ]]; then
  [[ "$remote" == "$sha" && "$main" == "$sha" ]]
else
  [[ "$main" == "$GITHUB_SHA" ]]
  gh auth setup-git
  if [[ -n "$CANDIDATE" ]]; then
    git fetch --depth=2 origin "refs/heads/bitwarden/$BROWSER"
    [[ "$(git rev-parse FETCH_HEAD)" == "$sha" ]]
    [[ "$(git show -s --format=%P FETCH_HEAD)" == "$main" ]]
    [[ "$(gh pr view "$PR" --json state,headRefOid,isDraft,baseRefName --jq 'select(.state == "OPEN" and (.isDraft | not) and .baseRefName == "main") | .headRefOid')" == "$sha" ]]
    gh api "repos/$GITHUB_REPOSITORY/statuses/$sha" -f context="Build and test" -f state=success -f target_url="$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID"
    git push --atomic origin "$sha:refs/heads/main" "$sha:$ref"
  else
    [[ "$MANUAL_VERSION" == "$version" ]]
    git push origin "HEAD:$ref"
  fi
fi
changes="- Warden now uses [Bitwarden ${BROWSER#browser-v}](https://github.com/bitwarden/clients/releases/tag/$BROWSER)."
if [[ -n "$MANUAL_VERSION" ]]; then
  changes="[View changes since $previous](https://github.com/$GITHUB_REPOSITORY/compare/$previous...$version)"
fi
gh release create "$version" bundle/Warden-Chrome.zip bundle/SHA256SUMS.txt \
  --verify-tag --latest --title "Warden $version" --notes-file - <<NOTES
### Changes

$changes

### Install in Chrome $minimum+

1. Download [Warden-Chrome.zip](https://github.com/$GITHUB_REPOSITORY/releases/download/$version/Warden-Chrome.zip) and unzip it to a folder you’ll keep.
2. Open \`chrome://extensions\` and turn on **Developer mode**.
3. Click **Load unpacked** and select the unzipped folder containing \`manifest.json\`.
NOTES
