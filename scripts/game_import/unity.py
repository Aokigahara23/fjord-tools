"""Unity layouts verified on PC revision 185812. All offsets are byte offsets."""
import io
import re
import struct
import zipfile

from PIL import Image

from .database import require

# object table, message type, Sprite type, Texture2D type
LAYOUT = {
    'qdb': (1215788, 4, 11, 2),
    'world': (668060, 11, 5, 7),
    'static': (1022972, 8, 54, 6),
    'duplicates': (504092, 16, 18, 5),
    'pooled_prefabs': (2766996, 31, 92, 27),
}


def string(data, pos):
    size, = struct.unpack_from('<I', data, pos)
    end = pos + 4 + size
    require(end <= len(data), 'Truncated Unity string')
    return data[pos + 4:end].decode(), (end + 3) & ~3


def pointer(data, pos):
    return struct.unpack_from('<q', data, pos)[0]


def save(image, root, group, name):
    path = root / 'assets' / group / f'{name}.png'
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path)
    return path.relative_to(root).as_posix()


def resources(read, root):
    data = read('resources.assets')
    require(string(data, 391472)[0] == 'uiFontIcons', 'Unknown font atlas')
    offset = pointer(data, 391472 + 108)
    pixels = read('resources.assets.resS')[offset:offset + 1024**2]
    atlas = Image.frombytes('RGBA', (1024, 1024), pixels, 'bcn', 7).transpose(Image.Transpose.FLIP_TOP_BOTTOM)
    styles, icons = {}, {}
    for match in re.compile(rb'Trait[A-Za-z]*').finditer(data, 18098768, 18111532):
        name, pos = string(data, match.start() - 4)
        styles[name] = string(data, pos + 4)[0]
    for match in re.compile(rb'uiStat[A-Za-z]+\0').finditer(data, 16500000, 16865000):
        name, pos = string(data, match.start() - 4)
        x, y, w, h = map(int, struct.unpack_from('<4f', data, pos))
        require(w == h == 64 and 0 <= x <= 960 and 0 <= y <= 960, f'Invalid icon {name}')
        icons[name] = save(atlas.crop((x, 1024-y-h, x+w, 1024-y)), root, 'stats', name)
    require(len(styles) == 13 and len(icons) == 57, 'Incomplete resources')
    return styles, icons


def objects(archive, group):
    table = LAYOUT[group][0]
    with archive.open(group + '.objects') as stream:
        size, = struct.unpack('<I', stream.read(4))
        header = stream.read(size)
        require(header.startswith(b'UnityFS\0') and len(header) == size, f'Bad header: {group}')
        last = -1
        while entry := stream.read(8):
            index, length = struct.unpack('<II', entry)
            uid, _, expected, kind = struct.unpack_from('<qQII', header, table + index * 24)
            require(index > last and expected == length, f'Bad object index: {group}/{index}')
            blob = stream.read(length)
            require(len(blob) == length, f'Truncated object: {group}/{uid}')
            yield kind, uid, blob
            last = index


def decode_texture(blob, pixels):
    name, pos = string(blob, 0)
    w, h, fmt = struct.unpack_from('<II8xI', blob, pos + 4)
    require(0 < w <= 8192 and 0 < h <= 8192, 'Invalid texture dimensions')
    require(len(pixels) == struct.unpack_from('<I', blob, len(blob)-96)[0], f'Bad pixels: {name}')
    if fmt == 4:
        image = Image.frombytes('RGBA', (w, h), pixels[:4*w*h])
    else:
        codec = {10: 1, 12: 3, 25: 7}[fmt]
        image = Image.frombytes('RGBA', (w, h), pixels, 'bcn', codec)
    return name, image.transpose(Image.Transpose.FLIP_TOP_BOTTOM)


def localization(blob, messages):
    _, pos = string(blob, 28)
    classes, factions = {}, {}
    for entries, stride in [(classes, 28), (factions, 16)]:
        count, = struct.unpack_from('<I', blob, pos)
        pos += 4
        for _ in range(count):
            key, = struct.unpack_from('<I', blob, pos)
            entries[key] = {'name': messages[pointer(blob, pos + 8)], 'template': ''}
            if stride == 28:
                entries[key]['template'] = messages.get(pointer(blob, pos + 20), '')
            pos += stride
        pos += 36  # three standalone localization pointers after the class list
    return classes, factions


def read_unity(read, roster, records, root):
    class_sprites = {}
    messages, views, sprites, textures = {}, {}, {}, {}
    class_data = None
    with zipfile.ZipFile(io.BytesIO(read('class-data.zip'))) as archive:
        files = set(archive.namelist())
        require(len(files) == len(archive.namelist()), 'Duplicate ZIP entries')
        archive.read('inventory.txt')
        for group, (_, message, sprite, texture) in LAYOUT.items():
            for kind, uid, blob in objects(archive, group):
                if kind == message:
                    _, pos = string(blob, 28)
                    _, pos = string(blob, pos)
                    text, _ = string(blob, pos + 8)
                    require(messages.setdefault(uid, text) == text, f'Ambiguous message {uid}')
                elif group == 'static' and kind == 158 and string(blob, 28)[0] == 'classesLocalization':
                    class_data = blob
                elif group == 'qdb' and kind == 102:
                    _, pos = string(blob, 28)
                    # The class view links the portrait and the transparent weapon symbol.
                    class_sprites[pointer(blob, pos)] = (pointer(blob, pos + 12), pointer(blob, pos + 24))
                elif group == 'qdb' and kind == 16:
                    _, pos = string(blob, 28)
                    guid = pointer(blob, pos)
                    if guid in records:
                        views[guid] = tuple(pointer(blob, pos + x) for x in (156, 172, 12))
                elif kind == sprite:
                    _, pos = string(blob, 0)
                    count, = struct.unpack_from('<I', blob, pos + 84)
                    pos += 88
                    for _ in range(count):
                        _, pos = string(blob, pos)
                    tid = pointer(blob, pos + 16)
                    require(sprites.setdefault(uid, tid) == tid, f'Ambiguous sprite {uid}')
                elif kind == texture:
                    key = f'pixels/{group}-{uid}.bin'
                    if key in files:
                        textures[uid] = (key, blob)
        require(len(textures) == sum(k.startswith('pixels/') for k in files) == 365, 'Incomplete textures')
        require(class_data is not None, 'Missing class localization')
        classes, factions = localization(class_data, messages)
        displays = {}
        wanted = {}
        for guid, (title, description, sprite) in views.items():
            display = {'name': messages.get(title, ''), 'template': messages.get(description, '')}
            if sprite:
                wanted.setdefault(sprites[sprite], []).append(display)
            displays[guid] = display
        require(wanted.keys() <= textures.keys(), 'Missing modifier texture')
        portraits, symbols = {}, {}
        for guid, role in roster.items():
            portrait, symbol = class_sprites[guid]
            display = classes[role['Class']]
            portraits[sprites[portrait]] = display
            symbols[sprites[symbol]] = display
        require(len(portraits) == 24 and portraits.keys() <= textures.keys(), 'Missing class portraits')
        require(len(symbols) == 24 and symbols.keys() <= textures.keys(), 'Missing class symbols')
        for uid in sorted(wanted.keys() | portraits.keys() | symbols.keys()):
            key, blob = textures[uid]
            _, image = decode_texture(blob, archive.read(key))
            if uid in wanted:
                path = save(image, root, 'effects', uid)
                for display in wanted[uid]:
                    display['icon'] = path
            if uid in portraits:
                portraits[uid]['portrait'] = save(image, root, 'classes', uid)
            if uid in symbols:
                bounds = image.getchannel('A').getbbox()
                require(bounds is not None, f'Empty class symbol {uid}')
                symbols[uid]['icon'] = save(image.crop(bounds), root, 'class-icons', uid)
        return classes, factions, displays
