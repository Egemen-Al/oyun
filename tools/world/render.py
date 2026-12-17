import json, sys, zlib, struct, collections
cols = json.load(open(sys.argv[1]))
out = sys.argv[2]
C = {
 'snow_layer': (240, 244, 250), 'snow': (235, 240, 248), 'grass_block': (110, 150, 80), 'spruce_leaves': (50, 85, 60),
 'spruce_log': (90, 65, 40), 'podzol': (110, 80, 45), 'stone': (125, 125, 125), 'dirt': (130, 95, 65), 'water': (50, 90, 200),
 'stone_bricks': (150, 150, 150), 'brown_concrete': (100, 65, 40), 'spruce_planks': (120, 90, 55), 'brick_block': (160, 80, 65),
 'red_wool': (170, 40, 40), 'red_concrete': (150, 35, 35), 'white_concrete': (220, 225, 230), 'white_wool': (235, 235, 235),
 'quartz_block': (235, 230, 225), 'glass': (180, 220, 240), 'packed_ice': (160, 190, 240), 'ice': (150, 190, 245),
 'green_wool': (80, 120, 30), 'red_terracotta': (145, 60, 45), 'brown_terracotta': (80, 55, 35), 'cyan_terracotta': (85, 90, 90),
 'andesite_wall': (135, 135, 135), 'tuff_wall': (105, 108, 100), 'oak_planks': (165, 135, 80), 'yellow_terracotta': (185, 130, 35),
 'red_nether_brick': (70, 10, 10), 'lodestone': (140, 140, 145),
}
COL={'red':(170,40,40),'green':(70,115,40),'white':(230,230,230),'yellow':(220,180,40),'blue':(50,70,170),'cyan':(30,130,140),'brown':(110,70,40),'black':(30,30,30),'gray':(90,90,95),'light_gray':(160,160,160),'orange':(220,120,30),'pink':(230,140,170),'purple':(120,50,160),'lime':(120,190,40),'magenta':(180,60,170),'light_blue':(100,170,220)}
def fb(n):
    for k in sorted(COL,key=len,reverse=True):
        if n.startswith(k+'_'): return COL[k]
    for kw,c in [('andesite',(140,140,140)),('deepslate',(70,70,75)),('quartz',(235,230,225)),('mud',(140,105,80)),('spruce',(115,85,50)),('dark_oak',(70,50,30)),('oak',(165,135,80)),('mangrove',(120,50,45)),('birch',(200,185,130)),('glass',(180,220,240)),('grass',(100,150,70)),('fern',(80,130,60)),('leaf',(120,110,60)),('ice',(150,190,245)),('stone',(130,130,130)),('granite',(160,110,90)),('lantern',(250,200,90)),('light_block',(240,244,250)),('mushroom',(170,60,50)),('poppy',(200,30,30)),('bush',(130,110,70)),('lodestone',(140,140,145)),('brick',(150,75,60))]:
        if kw in n: return c
    return (200,0,200)
xs = []; zs = []
pts = {}
for k, (y, n) in cols.items():
    x, z = map(int, k.split(',')); pts[(x, z)] = (y, n.replace('minecraft:', ''))
x0 = min(p[0] for p in pts); x1 = max(p[0] for p in pts); z0 = min(p[1] for p in pts); z1 = max(p[1] for p in pts)
if len(sys.argv) > 3:
    x0, z0, x1, z1 = map(int, sys.argv[3].split(','))
W = x1 - x0 + 1; H = z1 - z0 + 1
rows = []
built = set(['stone_bricks','brown_concrete','spruce_planks','brick_block','red_wool','red_concrete','white_concrete','white_wool','quartz_block','glass','green_wool','red_terracotta','brown_terracotta','cyan_terracotta','oak_planks','yellow_terracotta','red_nether_brick','lodestone','andesite_wall','tuff_wall','stripped_spruce_log','spruce_stairs','andesite_stairs','polished_andesite','andesite_slab','stone_brick_wall'])
dens = collections.Counter()
for z in range(z0, z1 + 1):
    r = bytearray([0])
    for x in range(x0, x1 + 1):
        p = pts.get((x, z))
        if not p: r += bytes((20, 20, 30)); continue
        y, n = p
        c = C.get(n) or fb(n)
        yw = pts.get((x - 1, z), p)[0]
        sh = 1.0 + max(-0.35, min(0.35, (y - yw) * 0.08))
        r += bytes(max(0, min(255, int(v * sh))) for v in c)
        if n in built: dens[(x // 64, z // 64)] += 1
    rows.append(bytes(r))
raw = b''.join(rows)
def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', W, H, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 6)) + chunk(b'IEND', b'')
open(out, 'wb').write(png)
print(W, H, 'origin', x0, z0)
for (gx, gz), c in dens.most_common(25): print('built cell x', gx * 64, 'z', gz * 64, c)
