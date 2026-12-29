"""Repackage the pinned official TizenTube Cobalt APK with the fork's player."""
import argparse
import hashlib
import re
from pathlib import Path
from zipfile import ZipFile

BUILDS = {
    'arm': ('armeabi-v7a', '72a3527f520db3a1b414916ad96481244e451c41e272ae33344ae5e79abb37dd'),
    'arm64': ('arm64-v8a', '4e3df211abb243cb06b06ba3676fe62c3d5b59baa47c1a0050cb180b3493e539'),
}
ORIGINAL = b'https://cdn.jsdelivr.net/npm/@foxreis/tizentube/dist/userScript.js'
PACKAGE = 'io.gh.reisxd.tizentube.cobalt'
FORK = 'io.gh.sergeydigl3.ttv.android'


def replace(data, old, new, count):
    # Keep offsets intact in binary XML, resource tables and C++ literals.
    if len(old) != len(new) or data.count(old) != count:
        raise ValueError(f'Unexpected size or number of occurrences of {old!r}')
    return data.replace(old, new)


def player_url(commit):
    if not re.fullmatch('[a-f0-9]{40}', commit):
        raise ValueError('Expected a full Git commit SHA')
    return f'https://cdn.jsdelivr.net/gh/Sergeydigl3/TizenTube@{commit[:11]}/v.js'


def package(arch, folder, url):
    abi, expected = BUILDS[arch]
    source = folder / f'cobalt-{arch}.apk'
    with source.open('rb') as f:
        if hashlib.file_digest(f, 'sha256').hexdigest() != expected:
            raise ValueError(f'{source}: upstream SHA-256 mismatch')
    lib = f'lib/{abi}/libchrobalt.so'
    manifest = 'AndroidManifest.xml'
    resources = 'resources.arsc'
    with ZipFile(source) as src, ZipFile(folder / f'{arch}-unsigned.apk', 'w') as dst:
        if not {lib, manifest, resources}.issubset(src.namelist()):
            raise ValueError('Unexpected APK layout')
        assert "classes4.dex" not in src.namelist()
        for entry in src.infolist():
            name = entry.filename
            data = src.read(entry)
            if name == lib:
                # The native loader and the connectivity probe use the same URL.
                data = replace(data, ORIGINAL, url.encode(), 2)
            elif name in (manifest, resources):
                data = replace(data, PACKAGE.encode('utf-16le'), FORK.encode('utf-16le'),
                               2 if name == manifest else 1)
                if name == manifest:
                    data = replace(data, "dev.cobalt.app.CobaltApplication".encode("utf-16le"),
                                   "dev.cobalt.app.VoTApplicationApp".encode("utf-16le"), 1)
                    data = replace(data, 'TizenTube'.encode('utf-16le'), 'Tizen VoT'.encode('utf-16le'), 1)
            entry.extra = b''
            dst.writestr(entry, data)
        dst.write(folder / "classes.dex", "classes4.dex", compress_type=8)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('commit')
    parser.add_argument('folder', type=Path)
    args = parser.parse_args()
    url = player_url(args.commit)
    print(url)
    for arch in BUILDS:
        package(arch, args.folder, url)
