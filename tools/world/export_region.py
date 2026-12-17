"""Egemen'in dünyasından 512 x 512'lik bölgeyi site biçimine çevirir.

Çıktı: <out>/region.json ve <out>/chunks/c_<cx>_<cz>.bin.gz
Parça içi indeks (y*16 + z)*16 + x, değer = palet indeksi (Uint16 LE).
"""
import array, gzip, json, os, shutil, sys, tempfile, zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bedrock

X0, Z0, SIZE = -560, -360, 512
SPAWN_XZ = (-360, -150)
AIR = 'minecraft:air'
NON_GROUND = {'minecraft:air', 'minecraft:light_block_15', 'minecraft:structure_void'}


def export(mcworld, out):
    tmp = tempfile.mkdtemp()
    try:
        with zipfile.ZipFile(mcworld) as z:
            z.extractall(tmp)
        return _export(os.path.join(tmp, 'db'), out)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def _export(db, out):
    palette = [AIR]
    pindex = {AIR: 0}
    blocks = {}  # (x, y, z) -> palette index (sadece hava olmayan)
    top = {}     # (x, z) -> en üst hava olmayan y
    for cx, cz, sy, idxs, pal in bedrock.iter_subchunks(db):
        bx0, bz0 = cx * 16, cz * 16
        if bx0 + 16 <= X0 or bx0 >= X0 + SIZE or bz0 + 16 <= Z0 or bz0 >= Z0 + SIZE:
            continue
        local = []
        for e in pal:
            if e.split('|')[0] == AIR:
                local.append(0)
                continue
            if e not in pindex:
                pindex[e] = len(palette)
                palette.append(e)
            local.append(pindex[e])
        for p, i in enumerate(idxs):
            pi = local[i] if i < len(local) else 0
            if pi == 0:
                continue
            x, z, y = bx0 + (p >> 8), bz0 + ((p >> 4) & 15), sy * 16 + (p & 15)
            if not (X0 <= x < X0 + SIZE and Z0 <= z < Z0 + SIZE):
                continue
            blocks[(x, y, z)] = pi
            if palette[pi].split('|')[0] not in NON_GROUND and y > top.get((x, z), -10 ** 9):
                top[(x, z)] = y
    y0 = min(top.values()) - 3
    y1 = max(y for (_, y, _) in blocks)
    H = y1 - y0 + 1

    sx, sz = SPAWN_XZ
    cands = sorted((top[(x, z)], x, z) for x in range(sx - 4, sx + 5) for z in range(sz - 4, sz + 5) if (x, z) in top)
    ty, spx, spz = cands[len(cands) // 2]
    spawn = [spx, ty + 1, spz]
    # Spawn'ın üstünde iki blok hava olsun
    while blocks.get((spx, spawn[1], spz)) or blocks.get((spx, spawn[1] + 1, spz)):
        spawn[1] += 1

    os.makedirs(os.path.join(out, 'chunks'), exist_ok=True)
    for cx in range(SIZE // 16):
        for cz in range(SIZE // 16):
            arr = array.array('H', bytes(16 * 16 * H * 2))
            for ly in range(H):
                y = y0 + ly
                for lz in range(16):
                    z = Z0 + cz * 16 + lz
                    base = (ly * 16 + lz) * 16
                    for lx in range(16):
                        v = blocks.get((X0 + cx * 16 + lx, y, z))
                        if v:
                            arr[base + lx] = v
            if sys.byteorder != 'little':
                arr.byteswap()
            with open(os.path.join(out, 'chunks', 'c_%d_%d.bin.gz' % (cx, cz)), 'wb') as f:
                f.write(gzip.compress(arr.tobytes(), 9))
    region = {'origin': [X0, y0, Z0], 'size': [SIZE, H, SIZE], 'chunk': 16, 'palette': palette, 'spawn': spawn}
    with open(os.path.join(out, 'region.json'), 'w', encoding='utf-8') as f:
        json.dump(region, f, indent=1)
    return region


if __name__ == '__main__':
    r = export(sys.argv[1], sys.argv[2])
    print('boyut', r['size'], 'palet', len(r['palette']), 'spawn', r['spawn'])
