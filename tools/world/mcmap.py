import struct, zlib, sys, os, json, collections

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
        d, i = root_nbt(v, i); pal.append(d.get('name', '?'))
    return y, (idxs, pal)

db = sys.argv[1]; out = sys.argv[2]
cols = {}  # (x,z) -> (y, name)
counts = collections.Counter()
for fn in sorted(os.listdir(db)):
    if not fn.endswith('.ldb'): continue
    for k, v in sstable(os.path.join(db, fn)):
        uk = k[:-8]
        if len(uk) not in (10, 14) or uk[-2] != 47: continue
        if len(uk) == 14: continue  # other dimensions
        cx, cz = struct.unpack_from('<ii', uk, 0); sy = struct.unpack_from('<b', uk, 9)[0]
        try:
            y, sc = subchunk(v)
        except Exception as e:
            continue
        if not sc: continue
        idxs, pal = sc
        for p in range(4096):
            name = pal[idxs[p]] if idxs[p] < len(pal) else '?'
            if name in ('minecraft:air', '?'): continue
            # index order: x*256 + z*16 + y
            bx = p >> 8; bz = (p >> 4) & 15; by = p & 15
            X = cx * 16 + bx; Z = cz * 16 + bz; Y = sy * 16 + by
            counts[name] += 1
            c = cols.get((X, Z))
            if c is None or Y > c[0]: cols[(X, Z)] = (Y, name)
xs = [k[0] for k in cols]; zs = [k[1] for k in cols]
info = dict(columns=len(cols), xmin=min(xs), xmax=max(xs), zmin=min(zs), zmax=max(zs),
            ymin=min(c[0] for c in cols.values()), ymax=max(c[0] for c in cols.values()),
            top_blocks=counts.most_common(60))
json.dump(info, open(out + '.json', 'w'), indent=1)
json.dump({'%d,%d' % k: v for k, v in cols.items()}, open(out + '.cols.json', 'w'))
print(json.dumps({k: info[k] for k in info if k != 'top_blocks'}))
for n, c in counts.most_common(40): print(c, n)
