"""Decode the MOON_QDB frame and resolve serialized types using IL2CPP v39."""
import io
import re
import struct
import tempfile
import uuid
from collections import deque
from compression import zstd

import msgpack


def require(ok, message):
    if not ok:
        raise ValueError(message)


def type_names(metadata):
    require(struct.unpack_from('<II', metadata) == (0xFAB11BAF, 39), 'Unsupported IL2CPP metadata')

    def table(index, width):
        offset, size, count = struct.unpack_from('<III', metadata, 8 + index * 12)
        require(size == width * count, f'Unsupported metadata table {index}')
        return range(offset, offset + size, width)

    strings = struct.unpack_from('<I', metadata, 32)[0]
    types = table(19, 82)
    attributes = table(25, 8)
    base = struct.unpack_from('<I', metadata, 8 + 24 * 12)[0]
    names = {}
    # Tokens are scoped to one assembly. Attribute ranges end at the next offset.
    for image in table(20, 36):
        first, count = struct.unpack_from('<HI', metadata, image + 8)
        start, length = struct.unpack_from('<II', metadata, image + 28)
        by_token = {}
        for pos in types[first:first + count]:
            token = struct.unpack_from('<I', metadata, pos + 78)[0]
            by_token[token] = strings + struct.unpack_from('<I', metadata, pos)[0]
        for pos in attributes[start:start + length]:
            token, begin, _, end = struct.unpack_from('<4I', metadata, pos)
            if token not in by_token:
                continue
            for match in re.finditer(rb'[0-9A-F]{8}(?:-[0-9A-F]{4}){3}-[0-9A-F]{12}',
                                     metadata[base + begin:base + end]):
                index = by_token[token]
                names[uuid.UUID(match[0].decode()).bytes] = metadata[index:metadata.index(0, index)].decode()
    return names


def asset_names(catalog):
    names = {}
    for match in re.finditer(rb'\x10\0\0\0([0-9A-F]{16})', catalog):
        for offset in (0, 8):
            pos = match.end() + offset
            size, = struct.unpack_from('<I', catalog, pos)
            if 6 < size < 256 and catalog[pos + 4:pos + 4 + size].endswith(b'.asset'):
                names[int(match[1], 16)] = catalog[pos + 4:pos + size - 2].decode()
                break
    return names


def normalize(value, types):
    if isinstance(value, msgpack.ExtType):
        if value.code != 100:
            return {'ext': value.code, 'hex': value.data.hex()}
        require(value.data in types, f'Unknown QDB type {value.data.hex()}')
        return {'type': types[value.data], 'uuid': value.data.hex()}
    if isinstance(value, bytes):
        return {'bytes': value.hex()}
    if isinstance(value, dict):
        result = {str(k): normalize(v, types) for k, v in value.items()}
        for field in ('Id', 'Guid'):
            if isinstance(result.get(field), dict) and 'Value' in result[field]:
                result[field]['Value'] = str(result[field]['Value']) if result[field]['Value'] else 0
        return result
    if isinstance(value, list):
        return [normalize(v, types) for v in value]
    if isinstance(value, int) and abs(value) >= 2**53:
        return str(value)
    return value


def references(value, path=''):
    if isinstance(value, dict):
        if isinstance(value.get('Id'), dict) and value['Id'].get('Value'):
            yield path, int(value['Id']['Value'])
        for key, child in value.items():
            yield from references(child, f'{path}.{key}' if path else key)
    elif isinstance(value, list):
        for i, child in enumerate(value):
            yield from references(child, f'{path}[{i}]')


def read_database(read):
    metadata = read('global-metadata.dat')
    types = type_names(metadata)
    start = metadata.index(bytes.fromhex('37a430ecf6e6ea58'))
    dictionary = zstd.ZstdDict(metadata[start:start + 112640])
    names = asset_names(read('catalog.bin'))
    db = read('quantumDatabase.bin')
    require(db[:8] == b'MOON_QDB', 'Invalid database header')
    size, count = struct.unpack_from('<II', db, 8)
    pos = 16 + count * 8
    # Keep packed records on disk. Decoding the entire world into a Python
    # dictionary at once would retain gigabytes of unrelated game data.
    classes, index = {}, {}
    with tempfile.TemporaryFile() as cache:
        with zstd.ZstdFile(io.BytesIO(db[pos + 6:pos + size]), zstd_dict=dictionary) as stream:
            unpack = msgpack.Unpacker(stream, strict_map_key=False)
            for _ in range(unpack.read_array_header()):
                tag, obj = unpack.unpack()
                guid = obj['Identifier']['Guid']['Value']
                if obj.get('Traits') and 'Class' in obj:
                    classes[guid] = obj
                packed = msgpack.packb([tag, obj])
                index[guid] = cache.tell(), len(packed)
                cache.write(packed)
        slots = [slot['Trait']['Id']['Value'] for cls in classes.values() for slot in cls['Traits']]
        require(len(classes) == 24 and all(len(c['Traits']) == 16 for c in classes.values())
                and len(set(slots)) == 384, 'Unexpected class roster')
        pending = deque(slots)
        records, missing = {}, []
        while pending:
            guid = pending.popleft()
            if guid in records:
                continue
            offset, length = index[guid]
            cache.seek(offset)
            tag, raw = msgpack.unpackb(cache.read(length), strict_map_key=False)
            refs = []
            for path, target in references(raw):
                refs.append({'path': path, 'target': str(target)})
                if target in index:
                    pending.append(target)
                else:
                    missing.append({'owner': str(guid), **refs[-1]})
            records[guid] = {'type': types[tag.data], 'uuid': tag.data.hex(),
                             'asset': names.get(guid), 'raw': normalize(raw, types), 'refs': refs}
    return classes, records, missing
