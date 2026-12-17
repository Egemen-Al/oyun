import gzip, json, os, shutil, sys, tempfile, unittest, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
WORLD = os.path.join(ROOT, 'kaynak', 'eggmns.mcworld')


class BedrockTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp()
        with zipfile.ZipFile(WORLD) as z:
            z.extractall(cls.tmp)
        cls.db = os.path.join(cls.tmp, 'db')

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def test_ust_blok_sayisi(self):
        import bedrock
        cols = set()
        for cx, cz, sy, idxs, pal in bedrock.iter_subchunks(self.db):
            for p, i in enumerate(idxs):
                if pal[i].split('|')[0] != 'minecraft:air':
                    cols.add((cx * 16 + (p >> 8), cz * 16 + ((p >> 4) & 15)))
        self.assertEqual(len(cols), 2049280)

    def test_durum_anahtari(self):
        import bedrock
        found = False
        for _, _, _, _, pal in bedrock.iter_subchunks(self.db):
            if any(e.startswith('minecraft:snow_layer|') and 'height=' in e for e in pal):
                found = True
                break
        self.assertTrue(found)


class ExportTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import export_region
        cls.out = tempfile.mkdtemp()
        export_region.export(WORLD, cls.out)
        with open(os.path.join(cls.out, 'region.json')) as f:
            cls.region = json.load(f)

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.out, ignore_errors=True)

    def block(self, x, y, z):
        ox, oy, oz = self.region['origin']
        H = self.region['size'][1]
        lx, ly, lz = x - ox, y - oy, z - oz
        cx, cz = lx // 16, lz // 16
        with open(os.path.join(self.out, 'chunks', 'c_%d_%d.bin.gz' % (cx, cz)), 'rb') as f:
            data = gzip.decompress(f.read())
        i = ((ly * 16) + (lz % 16)) * 16 + (lx % 16)
        return self.region['palette'][int.from_bytes(data[i * 2:i * 2 + 2], 'little')]

    def test_disa_aktarim(self):
        files = os.listdir(os.path.join(self.out, 'chunks'))
        self.assertEqual(len(files), 1024)
        H = self.region['size'][1]
        self.assertEqual(self.region['size'], [512, H, 512])
        self.assertEqual(self.region['palette'][0], 'minecraft:air')
        with open(os.path.join(self.out, 'chunks', 'c_0_0.bin.gz'), 'rb') as f:
            self.assertEqual(len(gzip.decompress(f.read())), 16 * 16 * H * 2)

    def test_spawn_hava(self):
        x, y, z = self.region['spawn']
        self.assertEqual(self.block(x, y, z).split('|')[0], 'minecraft:air')
        self.assertEqual(self.block(x, y + 1, z).split('|')[0], 'minecraft:air')
        self.assertNotEqual(self.block(x, y - 1, z).split('|')[0], 'minecraft:air')


class SpawnSecimTest(unittest.TestCase):
    def test_agacin_tepesine_degil_meydana(self):
        from export_region import pick_spawn
        top, blocks, names = {}, {}, ['minecraft:air', 'minecraft:stone', 'minecraft:spruce_leaves', 'minecraft:spruce_log']
        for x in range(-20, 21):
            for z in range(-20, 21):
                top[(x, z)] = 5
                blocks[(x, 5, z)] = 1
        # meydanın ortasında 20 blok yüksek ağaç (yaprak + gövde)
        for y in range(6, 26):
            for dx in range(-2, 3):
                for dz in range(-2, 3):
                    blocks[(dx, y, dz)] = 3 if dx == 0 and dz == 0 else 2
                    top[(dx, dz)] = 25
        x, y, z, yaw = pick_spawn(top, blocks, names, (0, 0))
        self.assertEqual(y, 6)
        self.assertGreaterEqual(max(abs(x), abs(z)), 3)
        self.assertLessEqual(max(abs(x), abs(z)), 6)
        self.assertNotIn((x, y, z), blocks)
        self.assertNotIn((x, y + 1, z), blocks)


if __name__ == '__main__':
    unittest.main()
