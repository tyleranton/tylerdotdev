#!/usr/bin/env bash
# Run from the repository root in the project shell.
set -euo pipefail
evidence=$(mktemp -d /tmp/tyler-evidence.XXXXXXXX)
echo "Evidence: $evidence"
work=$(mktemp -d /tmp/tyler-preview.XXXXXXXX)
server=""
echo "Scratch: $work"
cleanup() {
  if [[ -n ${server:-} ]]; then
    kill "$server" 2>/dev/null || true
    wait "$server" 2>/dev/null || true
  fi
  rm -rf -- "$work"
}
trap cleanup EXIT
trap 'exit 130' INT TERM
test -d node_modules/@11ty/eleventy
cp -R src scripts posts package.json eleventy.config.js CNAME .nojekyll "$work/"
ln -s "$PWD/node_modules" "$work/node_modules"
cd "$work"
slug="check-${work##*.}"
slug=${slug,,}
port=$(node -e "const s=require('net').createServer();s.listen(0,'127.0.0.1',()=>{console.log(s.address().port);s.close()})")
base="http://127.0.0.1:$port"
echo "$base/  $slug" | tee "$evidence/run.txt"
import_note() {
  printf '%s\n' '---' 'type: article' "title: $slug" '---' "$slug revision $1" > note.md
  npm run preview -- note.md --slug "$slug"
  cp "drafts/$slug.md" "$evidence/$1.md"
}
check_revision() {
  local file="$evidence/$1.html"
  for ((i=0;i<100;i++)); do
    kill -0 "$server"
    if curl -qfs --noproxy '*' --max-time 2 "$base/writing/$slug/" -o "$file" &&
       grep -Fq "<p>$slug revision $1</p>" "$file" && grep -Fq 'name="robots" content="noindex' "$file"; then
      grep -Fx "$slug revision $1" "$evidence/$1.md"
      grep -F "<p>$slug revision $1</p>" "$file"
      return
    fi
    sleep 0.1
  done
  echo "Preview failed. See $evidence/server.log" >&2
  return 1
}
import_note one
PORT="$port" node scripts/dev.js > "$evidence/server.log" 2>&1 &
server=$!
check_revision one
echo "Open $base/ → All writing → $slug. Confirm Draft and revision one. Press Enter to re-import."
read -r
import_note two
check_revision two
echo "Reload the same article. Confirm revision two replaced one. Press Enter to build and clean up."
read -r
npm run build > "$evidence/build.log" 2>&1
test -s _site/feed.xml && test -s _site/sitemap.xml || exit 1
node - "$slug" <<'JS' | tee -a "$evidence/run.txt"
const fs = require('node:fs')
const slug = process.argv[2]
for (const path of fs.readdirSync('_site', {recursive:true})) {
  if (path.includes(slug) || (/\.(html|xml)$/.test(path) && fs.readFileSync('_site/'+path,'utf8').includes(slug)))
    throw Error('Draft exposed in '+path)
}
console.log('Production paths, HTML and XML exclude '+slug)
JS
