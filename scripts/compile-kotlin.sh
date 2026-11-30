#!/usr/bin/env bash
set -x
cd /home/test/DhikrPlay/android || exit 9
export JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64
export ANDROID_HOME=/home/test/Android/Sdk
export ANDROID_SDK_ROOT=/home/test/Android/Sdk
export PATH="$JAVA_HOME/bin:/home/test/.local/node/bin:/usr/local/bin:/usr/bin:/bin"
./gradlew :dhikr-playback:compileReleaseKotlin --console=plain "$@"
echo "EXIT=$?"
