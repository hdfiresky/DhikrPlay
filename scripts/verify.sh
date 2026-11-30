#!/usr/bin/env bash
cd /home/test/DhikrPlay || exit 1
export PATH=/home/test/.local/node/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin

echo "== tsc =="
npx tsc --noEmit
echo "tsc_exit=$?"

echo "== non-latin text =="
grep -rnP '[\x{0600}-\x{06FF}]' src modules app.json docs README.md 2>/dev/null | head -20

echo "== kotlin class counts =="
for f in modules/dhikr-playback/android/src/main/java/expo/modules/dhikrplayback/*.kt; do
  printf '%s classes=%s\n' "$f" "$(grep -cE '^(class|data class|object) ' "$f")"
done

echo "== suspicious tokens =="
grep -rnE 'colo[a-z]*imary|rdText|٩٩٩' src modules 2>/dev/null | head -10

echo "== line counts =="
wc -l src/app/*.tsx src/components/*.tsx src/store/*.ts src/lib/*.ts modules/dhikr-playback/index.ts
