#!/usr/bin/env python3
"""Build a Class Planner snapshot from export-game-data.ps1 output."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import tarfile
import tempfile
import zipfile

from game_import.database import read_database, require
from game_import.planner import project
from game_import.unity import read_unity, resources

OUTPUT = Path(__file__).resolve().parents[1] / 'src/shared/game'
REQUIRED = {'build_version.json', 'catalog.bin', 'class-data.zip', 'global-metadata.dat',
            'quantumDatabase.bin', 'resources.assets', 'resources.assets.resS'}


def validate(archive):
    members = archive.getmembers()
    names = {m.name for m in members}
    require(len(names) == len(members) and all(m.isfile() for m in members), 'Unexpected TAR entries')
    manifest = json.load(archive.extractfile('manifest.json'))
    require(manifest['exporterVersion'] == 1, 'Unknown exporter version')
    build = manifest['build']
    require(str(json.load(archive.extractfile('build_version.json'))['SvnRevision']) == build,
            'Game revision mismatch')
    require(build == '185812', f'Unity layout for revision {build} has not been verified')
    expected = REQUIRED | ({'settings.json', 'catalog.hash'} if manifest['mode'] == 'Diagnostic' else set())
    require(names == expected | {'manifest.json'} and sorted(expected) == sorted(f['name'] for f in manifest['files']),
            'Archive contents differ from expected file list')
    for entry in manifest['files']:
        name = entry['name']
        with archive.extractfile(name) as f:
            require(entry['size'] == archive.getmember(name).size and
                    hashlib.file_digest(f, 'sha256').hexdigest() == entry['sha256'].lower(),
                    f'Size or SHA-256 mismatch: {name}')
    for warning in manifest['warnings']:
        print('Exporter warning:', warning)
    return build


def generate(archive, root):
    build = validate(archive)
    print(f'PC {build}: archive verified. Reading game database...', flush=True)

    def read(name):
        with archive.extractfile(name) as stream:
            return stream.read()

    roster, records, missing = read_database(read)
    print(f'{len(records)} reachable objects. Reading Unity assets...', flush=True)
    localized = read_unity(read, roster, records, root)
    styles, icons = resources(read, root)
    factions, entities = project(roster, records, localized)
    require(len(entities) == 1315 and sum(len(r['refs']) for r in records.values()) == 2568,
            'Unexpected dependency graph for PC 185812')
    require(missing == [{'owner': '2713165183109980875', 'path': 'Animations[0].ActorRef',
                         'target': '297688151033919996'}], 'Unexpected unresolved references')
    data = {'version': 1, 'build': build, 'factions': factions, 'entities': entities,
            'unresolved': missing, 'styles': styles, 'statIcons': icons}
    traits = [n for n in entities.values() if n['kind'] == 'trait']
    templates = sum(bool(re.search(r'\{\d+\}', n['display']['template'])) for n in traits)
    require(len(traits) == 384 and templates == 72 and
            sum('icon' in d for d in localized[2].values()) == 148, 'Incomplete trait or icon data')
    print(f'{len(factions)} factions, {len(roster)} classes, {len(traits)} traits, '
          f'{len(list(root.rglob("*.png")))} PNGs')
    print(f'{templates} trait templates contain placeholders. Unresolved references: {missing}')
    with (root / 'game-data.json').open('w', encoding='utf8') as file:
        json.dump(data, file, ensure_ascii=False, indent=2, allow_nan=False)
        file.write('\n')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    args = parser.parse_args()
    if OUTPUT.exists():
        spec = OUTPUT / 'game-data.json'
        require(spec.is_file() and not OUTPUT.is_symlink() and
                all(p.name in ('game-data.json', 'assets') for p in OUTPUT.iterdir()),
                f'Refusing to replace unrecognized folder: {OUTPUT}')
    with tempfile.TemporaryDirectory(dir=OUTPUT.parent, prefix='.import-') as tmp:
        stage = Path(tmp) / 'game'
        stage.mkdir()
        with tarfile.open(args.archive, 'r:') as archive:
            generate(archive, stage)
        backup = Path(tmp) / 'previous'
        if OUTPUT.exists():
            for old in OUTPUT.rglob('*'):
                new = stage / old.relative_to(OUTPUT)
                require(not old.is_symlink() and (old.is_dir() or new.is_file()),
                        f'Unexpected file in generated directory: {old}')
            OUTPUT.rename(backup)
        try:
            stage.rename(OUTPUT)
        except BaseException:
            if backup.exists():
                backup.rename(OUTPUT)
            raise
    print('Generated', OUTPUT / 'game-data.json')


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, KeyError, tarfile.TarError, zipfile.BadZipFile) as exc:
        raise SystemExit(f'Import failed: {exc}') from exc
