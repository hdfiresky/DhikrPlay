#!/usr/bin/env bash
set -x
cd /home/test/DhikrPlay/android || exit 1
ls -la /home/test/.gradle/caches/9.4.1/executionHistory 2>&1 | head -20
find /home/test/.gradle -name '*.lock' -size 0 2>/dev/null | head -20
./gradlew --stop 2>&1 | tail -5
rm -rf /home/test/.gradle/caches/9.4.1/executionHistory
rm -rf /home/test/.gradle/caches/9.4.1/fileHashes
rm -rf /home/test/DhikrPlay/android/.gradle
echo CLEANED
