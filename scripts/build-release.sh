#!/usr/bin/env bash
set -e
ABI="${1:?usage: build-release.sh <abi> (x86_64 | arm64-v8a)}"
cd /home/test/DhikrPlay/android
export JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64
export ANDROID_HOME=/home/test/Android/Sdk
export ANDROID_SDK_ROOT=/home/test/Android/Sdk
export PATH="$JAVA_HOME/bin:/home/test/.local/node/bin:/usr/local/bin:/usr/bin:/bin"

OUT=/home/test/DhikrPlay/dist
mkdir -p "$OUT"

# One ABI at a time, two workers, small heap: five simultaneous clang builds
# otherwise exhaust the 8 GB WSL VM and the whole distro gets OOM-killed.
./gradlew :app:assembleRelease \
  -PreactNativeArchitectures="$ABI" \
  -Dorg.gradle.jvmargs="-Xmx1280m -XX:MaxMetaspaceSize=512m" \
  --no-parallel --max-workers=1 --console=plain
SRC=app/build/outputs/apk/release/app-release.apk
DEST="$OUT/DhikrPlay-$ABI-release.apk"
cp "$SRC" "$DEST"
echo "APK=$DEST"
ls -lh "$DEST"
echo "--- packaged ABIs ---"
unzip -l "$DEST" | grep 'lib/' | awk '{print $4}' | cut -d/ -f2 | sort -u
