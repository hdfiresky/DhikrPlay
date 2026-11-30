#!/usr/bin/env bash
set -o pipefail
cd /home/test/DhikrPlay/android || exit 1
export JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64
export ANDROID_HOME=/home/test/Android/Sdk
export ANDROID_SDK_ROOT=/home/test/Android/Sdk
export PATH="$JAVA_HOME/bin:/home/test/.local/node/bin:/usr/local/bin:/usr/bin:/bin"
./gradlew assembleRelease --no-daemon --console=plain 2>&1
status=$?
echo "GRADLE_EXIT=$status"
ls -la app/build/outputs/apk/release/ 2>&1
exit $status
