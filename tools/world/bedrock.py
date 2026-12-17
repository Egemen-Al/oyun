"""Minecraft Bedrock dünyası (LevelDB) okuyucu: sadece standart kütüphane."""
import os, struct, zlib

KEEP_STATES = {'facing_direction', 'weirdo_direction', 'direction', 'upside_down_bit', 'top_slot_bit',
               'minecraft:vertical_half', 'minecraft:cardinal_direction', 'height', 'pillar_axis',
               'open_bit', 'upper_block_bit'}


def palette_key(d):
    name = d.get('name', '?')
    states = d.get('states') or {}
    parts = ['%s=%s' % (k, states[k]) for k in sorted(states) if k in KEEP_STATES]
    return name + ('|' + ','.join(parts) if parts else '')


def varint(b, i):
    r = s = 0
    while True:
        c = b[i]; i += 1
        r |= (c & 0x7f) << s; s += 7
        if not c & 0x80: return r, i

def decomp(raw, t):
    if t == 0: return raw
    if t == 2: return zlib.decompress(raw)
    if t == 4: return zlib.decompress(raw, -15)
    raise Exception("comp %d" % t)

def read_block(f, off, size):
    f.seek(off); raw = f.read(size + 5)
    return decomp(raw[:size], raw[size])

def block_entries(b):
    nres = struct.unpack_from('<I', b, len(b) - 4)[0]
    end = len(b) - 4 - 4 * nres
    i = 0; key = b''
    while i < end:
        sh, i = varint(b, i); ns, i = varint(b, i); vl, i = varint(b, i)
        key = key[:sh] + b[i:i + ns]; i += ns
        val = b[i:i + vl]; i += vl
        yield key, val

def sstable(path):
    with open(path, 'rb') as f:
        f.seek(-48, 2); foot = f.read(48)
        i = 0
        _, i = varint(foot, i); _, i = varint(foot, i)
        io, i = varint(foot, i); isz, i = varint(foot, i)
        idx = read_block(f, io, isz)
        for _, h in block_entries(idx):
            o, j = varint(h, 0); s, j = varint(h, j)
            for k, v in block_entries(read_block(f, o, s)):
                yield k, v

# little-endian NBT
def nbt(b, i, t):
    if t == 1: return b[i], i + 1
    if t == 2: return struct.unpack_from('<h', b, i)[0], i + 2
    if t == 3: return struct.unpack_from('<i', b, i)[0], i + 4
    if t == 4: return struct.unpack_from('<q', b, i)[0], i + 8
    if t == 5: return None, i + 4
    if t == 6: return None, i + 8
    if t == 7:
        n = struct.unpack_from('<i', b, i)[0]; return None, i + 4 + n
    if t == 8:
        n = struct.unpack_from('<H', b, i)[0]; return b[i + 2:i + 2 + n].decode('utf-8', 'replace'), i + 2 + n
    if t == 9:
        et = b[i]; n = struct.unpack_from('<i', b, i + 1)[0]; i += 5; out = []
        for _ in range(n):
            v, i = nbt(b, i, et); out.append(v)
        return out, i
    if t == 10:
        d = {}
        while True:
            tt = b[i]; i += 1
            if tt == 0: return d, i
            n = struct.unpack_from('<H', b, i)[0]; name = b[i + 2:i + 2 + n].decode('utf-8', 'replace'); i += 2 + n
            d[name], i = nbt(b, i, tt)
    if t == 11:
        n = struct.unpack_from('<i', b, i)[0]; return None, i + 4 + 4 * n
    if t == 12:
        n = struct.unpack_from('<i', b, i)[0]; return None, i + 4 + 8 * n
    raise Exception('nbt %d' % t)

def root_nbt(b, i):
    t = b[i]; n = struct.unpack_from('<H', b, i + 1)[0]; i += 3 + n
    return nbt(b, i, t)

def subchunk(v):
    ver = v[0]; i = 1
    if ver not in (8, 9): return None, None
    n = v[i]; i += 1
    y = None
    if ver == 9:
        y = struct.unpack_from('<b', v, i)[0]; i += 1
    hdr = v[i]; i += 1
    bits = hdr >> 1
    if bits == 0:
        idxs = [0] * 4096
    else:
        per = 32 // bits; words = (4096 + per - 1) // per
        idxs = []
        for w in range(words):
            word = struct.unpack_from('<I', v, i + 4 * w)[0]
            for k in range(per):
                if len(idxs) < 4096: idxs.append((word >> (k * bits)) & ((1 << bits) - 1))
        i += 4 * words
    pc = struct.unpack_from('<i', v, i)[0] if bits else 1; i += 4 if bits else 0
    if bits == 0:
        pc = 1
    pal = []
    for _ in range(pc):
        d, i = root_nbt(v, i); pal.append(palette_key(d))
    return y, (idxs, pal)



def iter_subchunks(db_dir):
    """Overworld alt parçaları: (cx, cz, sy, idxs[4096], palette). İndeks x*256 + z*16 + y."""
    latest = {}
    for fn in sorted(os.listdir(db_dir)):
        if not fn.endswith('.ldb'):
            continue
        for k, v in sstable(os.path.join(db_dir, fn)):
            uk, tag = k[:-8], struct.unpack_from('<Q', k, len(k) - 8)[0]
            if len(uk) != 10 or uk[8] != 47:
                continue
            seq, kind = tag >> 8, tag & 0xff
            if uk not in latest or seq > latest[uk][0]:
                latest[uk] = (seq, kind, v)
    for uk, (seq, kind, v) in latest.items():
        if kind != 1:
            continue
        cx, cz = struct.unpack_from('<ii', uk, 0)
        sy = struct.unpack_from('<b', uk, 9)[0]
        try:
            _, sc = subchunk(v)
        except Exception:
            continue
        if not sc:
            continue
        idxs, pal = sc
        yield cx, cz, sy, idxs, pal
