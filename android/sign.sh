#!/usr/bin/env bash
set -euo pipefail
input=$1
output=$2
mkdir -p "$output"
for abi in arm arm64; do
    apk="$output/TizenTube-VoT-$abi.apk"
    zipalign -f -P 16 4 "$input/$abi-unsigned.apk" "$input/$abi-aligned.apk"
    apksigner sign --ks "$VOT_KEYSTORE" --ks-key-alias vot \
        --ks-pass env:VOT_ANDROID_PASSWORD --v4-signing-enabled false \
        --out "$apk" "$input/$abi-aligned.apk"
    zipalign -c -P 16 4 "$apk"
    apksigner verify --verbose --print-certs "$apk"
    aapt dump badging "$apk" > "$input/$abi.info"
    grep -F "package: name='io.gh.sergeydigl3.ttv.android'" "$input/$abi.info"
    grep -F "application: label='Tizen VoT'" "$input/$abi.info"
    expected=armeabi-v7a
    if [[ $abi == arm64 ]]; then expected=arm64-v8a; fi
    grep -F "native-code: '$expected'" "$input/$abi.info"
done
(cd "$output" && sha256sum *.apk > SHA256SUMS)
