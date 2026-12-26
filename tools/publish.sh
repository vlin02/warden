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
if [[ -n "$UPSTREAM_SHA" ]]; then
  [[ "$UPSTREAM_SHA" =~ ^[0-9a-f]{40}$ ]]
  git apply --index source/update.patch
  grep -Fq "$UPSTREAM_SHA" NOTICE
  grep -Fq "$BROWSER" NOTICE
  git diff --cached --stat
fi
if [[ "$VERIFY" == true ]]; then exit 0; fi
[[ "$VERIFY" == false && "$GITHUB_REF" == refs/heads/main ]]
[[ "$(git rev-parse HEAD)" == "$GITHUB_SHA" ]]
minimum=$(jq -er '.minimum_chrome_version | split(".")[0]' bundle/manifest.json)
ref="refs/tags/$version"
remote=$(git ls-remote origin "$ref")
if [[ -n "$remote" ]]; then
  git fetch --depth=2 origin "$ref"
  commit=$(git rev-parse FETCH_HEAD)
  [[ "$commit" == "$(git ls-remote origin refs/heads/main | cut -f1)" ]]
  [[ "$(git rev-parse "$commit^{tree}")" == "$(git write-tree)" ]]
  if [[ -n "$UPSTREAM_SHA" ]]; then
    [[ "$(git show -s --format=%P "$commit")" == "$GITHUB_SHA" ]]
  else
    [[ "$commit" == "$GITHUB_SHA" ]]
  fi
else
  [[ -n "$UPSTREAM_SHA" ]]
  git config user.name 'github-actions[bot]'
  git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
  git commit -m "Update Bitwarden to $BROWSER"
  gh auth setup-git
  git push --atomic origin HEAD:refs/heads/main "HEAD:$ref"
fi
gh release create "$version" bundle/Warden-Chrome.zip bundle/SHA256SUMS.txt \
  --verify-tag --latest --title "Warden $version" --notes-file - <<NOTES
### Changes

- Warden now uses [Bitwarden ${BROWSER#browser-v}](https://github.com/bitwarden/clients/releases/tag/$BROWSER).

### Install in Chrome $minimum+

1. Download [Warden-Chrome.zip](https://github.com/$GITHUB_REPOSITORY/releases/download/$version/Warden-Chrome.zip) and unzip it to a folder you’ll keep.
2. Open \`chrome://extensions\` and turn on **Developer mode**.
3. Click **Load unpacked** and select the unzipped folder containing \`manifest.json\`.
NOTES
