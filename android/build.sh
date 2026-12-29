set -eu
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
jar=${ANDROID_JAR:-$ANDROID_HOME/platforms/android-35/android.jar}
echo 'package dev.cobalt.app; public class CobaltApplication extends android.app.Application {}' > "$out/CobaltApplication.java"
javac --release 8 -cp "$jar" -d "$out" "$out/CobaltApplication.java" android/VoTApplicationApp.java
d8 --min-api 24 --lib "$jar" --output "$1" "$out"/dev/cobalt/app/VoT*.class
