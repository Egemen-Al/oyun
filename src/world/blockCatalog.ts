// Yapı modu envanteri: sekmelere ayrılmış blok listesi ve Türkçe adları.
// Adlar haritanın (Bedrock) adlarıyla aynı; dokular bizim çizimlerimiz ve Egemen'in paketi.

export interface CatalogTab { id: string; ad: string; icon: string; items: string[] }

const COLORS = ['white', 'light_gray', 'gray', 'black', 'brown', 'red', 'orange', 'yellow', 'lime', 'green', 'cyan', 'light_blue', 'blue', 'purple', 'magenta', 'pink'];
const WOODS = ['oak', 'spruce', 'birch', 'jungle', 'acacia', 'dark_oak', 'mangrove', 'cherry', 'pale_oak', 'bamboo', 'crimson', 'warped'];

const mc = (n: string) => 'minecraft:' + n;

function woodItems(): string[] {
  const out: string[] = [];
  for (const w of WOODS) {
    const nether = w === 'crimson' || w === 'warped';
    out.push(`${w}_planks`);
    if (w === 'bamboo') out.push('bamboo_block', 'stripped_bamboo_block', 'bamboo_mosaic');
    else {
      const log = nether ? 'stem' : 'log', wood = nether ? 'hyphae' : 'wood';
      out.push(`${w}_${log}`, `stripped_${w}_${log}`, `${w}_${wood}`, `stripped_${w}_${wood}`);
    }
    out.push(`${w}_stairs`, `${w}_slab`, `${w}_fence`);
  }
  return out;
}

// [blok, merdiven/yarım/duvar için kök ad (yoksa boş), hangileri var: s=stairs l=slab w=wall]
const STONE_SETS: [string, string, string][] = [
  ['stone', 'stone', 'sl'], ['cobblestone', 'cobblestone', 'slw'], ['mossy_cobblestone', 'mossy_cobblestone', 'slw'], ['smooth_stone', 'smooth_stone', 'l'],
  ['stone_bricks', 'stone_brick', 'slw'], ['mossy_stone_bricks', 'mossy_stone_brick', 'slw'], ['cracked_stone_bricks', '', ''], ['chiseled_stone_bricks', '', ''],
  ['granite', 'granite', 'slw'], ['polished_granite', 'polished_granite', 'sl'], ['diorite', 'diorite', 'slw'], ['polished_diorite', 'polished_diorite', 'sl'],
  ['andesite', 'andesite', 'slw'], ['polished_andesite', 'polished_andesite', 'sl'], ['deepslate', '', ''], ['cobbled_deepslate', 'cobbled_deepslate', 'slw'],
  ['polished_deepslate', 'polished_deepslate', 'slw'], ['deepslate_bricks', 'deepslate_brick', 'slw'], ['deepslate_tiles', 'deepslate_tile', 'slw'],
  ['chiseled_deepslate', '', ''], ['tuff', 'tuff', 'slw'], ['polished_tuff', 'polished_tuff', 'slw'], ['tuff_bricks', 'tuff_brick', 'slw'], ['chiseled_tuff', '', ''],
  ['bricks', 'brick', 'slw'], ['mud_bricks', 'mud_brick', 'slw'], ['packed_mud', '', ''], ['resin_bricks', 'resin_brick', 'slw'],
  ['sandstone', 'sandstone', 'slw'], ['cut_sandstone', '', ''], ['chiseled_sandstone', '', ''], ['smooth_sandstone', 'smooth_sandstone', 'sl'],
  ['red_sandstone', 'red_sandstone', 'slw'], ['prismarine', 'prismarine', 'slw'], ['prismarine_bricks', 'prismarine_bricks', 'sl'], ['dark_prismarine', 'dark_prismarine', 'sl'],
  ['nether_bricks', 'nether_brick', 'slw'], ['red_nether_bricks', 'red_nether_brick', 'slw'], ['blackstone', 'blackstone', 'slw'],
  ['polished_blackstone', 'polished_blackstone', 'slw'], ['polished_blackstone_bricks', 'polished_blackstone_brick', 'slw'],
  ['end_stone', '', ''], ['end_stone_bricks', 'end_stone_brick', 'slw'], ['purpur_block', 'purpur', 'sl'], ['purpur_pillar', '', ''],
  ['quartz_block', 'quartz', 'sl'], ['quartz_bricks', '', ''], ['quartz_pillar', '', ''], ['chiseled_quartz_block', '', ''], ['smooth_quartz', 'smooth_quartz', 'sl'],
];

function stoneItems(): string[] {
  const out: string[] = [];
  for (const [b, root, k] of STONE_SETS) {
    out.push(b);
    if (k.includes('s')) out.push(`${root}_stairs`);
    if (k.includes('l')) out.push(`${root}_slab`);
    if (k.includes('w')) out.push(`${root}_wall`);
  }
  return out;
}

const METALS = [
  'iron_block', 'gold_block', 'diamond_block', 'emerald_block', 'lapis_block', 'redstone_block', 'coal_block', 'netherite_block', 'amethyst_block',
  'raw_iron_block', 'raw_copper_block', 'raw_gold_block', 'copper_block', 'exposed_copper', 'weathered_copper', 'oxidized_copper', 'cut_copper',
  'chiseled_copper', 'copper_grate', 'glass', 'tinted_glass', 'glass_pane', 'iron_bars',
];

function colorItems(): string[] {
  const out: string[] = [];
  for (const t of ['wool', 'carpet', 'concrete', 'concrete_powder', 'terracotta', 'glazed_terracotta', 'stained_glass', 'stained_glass_pane']) {
    if (t === 'terracotta') out.push('hardened_clay');
    for (const c of COLORS) out.push(`${c}_${t}`);
  }
  return out;
}

const NATURAL = [
  'grass_block', 'snow', 'snow_layer', 'ice', 'packed_ice', 'blue_ice', 'dirt', 'coarse_dirt', 'rooted_dirt', 'podzol', 'mycelium', 'grass_path',
  'mud', 'clay', 'gravel', 'sand', 'red_sand', 'moss_block', 'moss_carpet', 'pale_moss_block', 'calcite', 'dripstone_block', 'stone', 'deepslate',
  'coal_ore', 'iron_ore', 'copper_ore', 'gold_ore', 'redstone_ore', 'lapis_ore', 'diamond_ore', 'emerald_ore',
  'deepslate_coal_ore', 'deepslate_iron_ore', 'deepslate_copper_ore', 'deepslate_gold_ore', 'deepslate_redstone_ore', 'deepslate_lapis_ore',
  'deepslate_diamond_ore', 'deepslate_emerald_ore', 'oak_leaves', 'spruce_leaves', 'birch_leaves', 'jungle_leaves', 'acacia_leaves',
  'dark_oak_leaves', 'mangrove_leaves', 'cherry_leaves', 'pale_oak_leaves', 'azalea_leaves', 'pumpkin', 'carved_pumpkin', 'melon_block',
  'hay_block', 'bone_block', 'sponge', 'honeycomb_block', 'dried_kelp_block', 'red_mushroom_block', 'brown_mushroom_block', 'mushroom_stem',
  'tube_coral_block', 'brain_coral_block', 'bubble_coral_block', 'fire_coral_block', 'horn_coral_block', 'dead_tube_coral_block',
  'netherrack', 'soul_sand', 'soul_soil', 'basalt', 'smooth_basalt', 'magma', 'glowstone', 'obsidian', 'crying_obsidian', 'nether_wart_block',
  'warped_wart_block', 'shroomlight', 'end_stone', 'sculk', 'bedrock',
];

const PLANTS = [
  'short_grass', 'fern', 'tall_grass', 'large_fern', 'deadbush', 'bush', 'firefly_bush', 'sweet_berry_bush', 'dandelion', 'poppy', 'blue_orchid',
  'allium', 'azure_bluet', 'red_tulip', 'orange_tulip', 'white_tulip', 'pink_tulip', 'oxeye_daisy', 'cornflower', 'lily_of_the_valley',
  'torchflower', 'sunflower', 'lilac', 'rose_bush', 'pink_petals', 'leaf_litter', 'oak_sapling', 'spruce_sapling', 'birch_sapling',
  'jungle_sapling', 'acacia_sapling', 'dark_oak_sapling', 'cherry_sapling', 'brown_mushroom', 'red_mushroom', 'vine', 'seagrass',
  'spore_blossom', 'weeping_vines',
];

const DECOR = [
  'lantern', 'soul_lantern', 'torch', 'campfire', 'soul_campfire', 'sea_lantern', 'ochre_froglight', 'verdant_froglight', 'pearlescent_froglight',
  'redstone_lamp', 'lit_pumpkin', 'glowstone', 'shroomlight', 'crafting_table', 'furnace', 'blast_furnace', 'smoker', 'barrel', 'chest',
  'bookshelf', 'chiseled_bookshelf', 'jukebox', 'noteblock', 'loom', 'lodestone', 'target', 'tnt', 'ladder', 'scaffolding', 'iron_chain',
];

export const TABS: CatalogTab[] = [
  { id: 'yapi', ad: 'Yapı blokları', icon: mc('bricks'), items: [...woodItems(), ...stoneItems(), ...METALS].map(mc) },
  { id: 'renk', ad: 'Renkli bloklar', icon: mc('cyan_wool'), items: colorItems().map(mc) },
  { id: 'doga', ad: 'Doğa', icon: mc('grass_block'), items: NATURAL.map(mc) },
  { id: 'bitki', ad: 'Bitkiler', icon: mc('poppy'), items: PLANTS.map(mc) },
  { id: 'isik', ad: 'Işık ve eşyalar', icon: mc('lantern'), items: DECOR.map(mc) },
];

export const ALL_ITEMS = [...new Set(TABS.flatMap((t) => t.items))];

// ---------- Türkçe adlar ----------
const RENK: Record<string, string> = {
  white: 'Beyaz', light_gray: 'Açık gri', gray: 'Gri', black: 'Siyah', brown: 'Kahverengi', red: 'Kırmızı', orange: 'Turuncu', yellow: 'Sarı',
  lime: 'Fıstık yeşili', green: 'Yeşil', cyan: 'Camgöbeği', light_blue: 'Açık mavi', blue: 'Mavi', purple: 'Mor', magenta: 'Eflatun', pink: 'Pembe',
};
const AGAC: Record<string, string> = {
  oak: 'Meşe', spruce: 'Ladin', birch: 'Huş', jungle: 'Tropik', acacia: 'Akasya', dark_oak: 'Koyu meşe', mangrove: 'Mangrov', cherry: 'Kiraz',
  pale_oak: 'Soluk meşe', bamboo: 'Bambu', crimson: 'Kızıl', warped: 'Çarpık', azalea: 'Açelya',
};
const RENKLI: Record<string, string> = {
  wool: 'yün', carpet: 'halı', concrete: 'beton', concrete_powder: 'beton tozu', terracotta: 'pişmiş kil', glazed_terracotta: 'sırlı kil',
  stained_glass: 'vitray', stained_glass_pane: 'vitray panel',
};
const AGAC_PARCA: Record<string, string> = {
  planks: 'tahta', log: 'kütük', stem: 'gövde', wood: 'odun', hyphae: 'odun', stairs: 'merdiven', slab: 'yarım blok', fence: 'çit', leaves: 'yaprağı',
  sapling: 'fidanı', block: 'blok', mosaic: 'mozaik',
};
const AD: Record<string, string> = {
  stone: 'Taş', cobblestone: 'Parke taşı', mossy_cobblestone: 'Yosunlu parke taşı', smooth_stone: 'Düz taş', stone_bricks: 'Taş tuğla',
  stone_brick: 'Taş tuğla', mossy_stone_bricks: 'Yosunlu taş tuğla', mossy_stone_brick: 'Yosunlu taş tuğla', cracked_stone_bricks: 'Çatlak taş tuğla',
  chiseled_stone_bricks: 'Oymalı taş tuğla', granite: 'Granit', polished_granite: 'Cilalı granit', diorite: 'Diyorit', polished_diorite: 'Cilalı diyorit',
  andesite: 'Andezit', polished_andesite: 'Cilalı andezit', deepslate: 'Derin kayrak', cobbled_deepslate: 'Kırma derin kayrak',
  polished_deepslate: 'Cilalı derin kayrak', deepslate_bricks: 'Derin kayrak tuğla', deepslate_brick: 'Derin kayrak tuğla',
  deepslate_tiles: 'Derin kayrak karo', deepslate_tile: 'Derin kayrak karo', chiseled_deepslate: 'Oymalı derin kayrak', tuff: 'Tüf',
  polished_tuff: 'Cilalı tüf', tuff_bricks: 'Tüf tuğla', tuff_brick: 'Tüf tuğla', chiseled_tuff: 'Oymalı tüf', bricks: 'Tuğla', brick: 'Tuğla',
  mud_bricks: 'Kerpiç', mud_brick: 'Kerpiç', packed_mud: 'Sıkışmış çamur', resin_bricks: 'Reçine tuğla', resin_brick: 'Reçine tuğla',
  sandstone: 'Kumtaşı', cut_sandstone: 'Kesme kumtaşı', chiseled_sandstone: 'Oymalı kumtaşı', smooth_sandstone: 'Düz kumtaşı',
  red_sandstone: 'Kızıl kumtaşı', prismarine: 'Prizmarin', prismarine_bricks: 'Prizmarin tuğla', dark_prismarine: 'Koyu prizmarin',
  nether_bricks: 'Cehennem tuğlası', nether_brick: 'Cehennem tuğlası', red_nether_bricks: 'Kızıl cehennem tuğlası', red_nether_brick: 'Kızıl cehennem tuğlası',
  blackstone: 'Karataş', polished_blackstone: 'Cilalı karataş', polished_blackstone_bricks: 'Cilalı karataş tuğla', polished_blackstone_brick: 'Cilalı karataş tuğla',
  end_stone: 'Son taşı', end_stone_bricks: 'Son taşı tuğla', end_stone_brick: 'Son taşı tuğla', purpur_block: 'Purpur', purpur: 'Purpur',
  purpur_pillar: 'Purpur sütun', quartz_block: 'Kuvars', quartz: 'Kuvars', quartz_bricks: 'Kuvars tuğla', quartz_pillar: 'Kuvars sütun',
  chiseled_quartz_block: 'Oymalı kuvars', smooth_quartz: 'Düz kuvars',
  iron_block: 'Demir blok', gold_block: 'Altın blok', diamond_block: 'Elmas blok', emerald_block: 'Zümrüt blok', lapis_block: 'Lapis blok',
  redstone_block: 'Kızıltaş blok', coal_block: 'Kömür blok', netherite_block: 'Netherit blok', amethyst_block: 'Ametist blok',
  raw_iron_block: 'Ham demir blok', raw_copper_block: 'Ham bakır blok', raw_gold_block: 'Ham altın blok', copper_block: 'Bakır blok',
  exposed_copper: 'Eskimiş bakır', weathered_copper: 'Yıpranmış bakır', oxidized_copper: 'Paslı bakır', cut_copper: 'Kesme bakır',
  chiseled_copper: 'Oymalı bakır', copper_grate: 'Bakır ızgara', glass: 'Cam', tinted_glass: 'Füme cam', glass_pane: 'Cam panel', iron_bars: 'Demir parmaklık',
  hardened_clay: 'Pişmiş kil', grass_block: 'Çimen', snow: 'Kar', snow_layer: 'Kar katmanı', ice: 'Buz', packed_ice: 'Sıkışmış buz', blue_ice: 'Mavi buz',
  dirt: 'Toprak', coarse_dirt: 'İri toprak', rooted_dirt: 'Köklü toprak', podzol: 'Podzol', mycelium: 'Miselyum', grass_path: 'Patika', mud: 'Çamur',
  clay: 'Kil', gravel: 'Çakıl', sand: 'Kum', red_sand: 'Kızıl kum', moss_block: 'Yosun', moss_carpet: 'Yosun halı', pale_moss_block: 'Soluk yosun',
  calcite: 'Kalsit', dripstone_block: 'Damlataş', pumpkin: 'Bal kabağı', carved_pumpkin: 'Oyma bal kabağı', melon_block: 'Karpuz', hay_block: 'Saman balyası',
  bone_block: 'Kemik blok', sponge: 'Sünger', honeycomb_block: 'Petek', dried_kelp_block: 'Kuru yosun', red_mushroom_block: 'Kırmızı mantar blok',
  brown_mushroom_block: 'Kahverengi mantar blok', mushroom_stem: 'Mantar sapı', tube_coral_block: 'Mavi mercan', brain_coral_block: 'Pembe mercan',
  bubble_coral_block: 'Mor mercan', fire_coral_block: 'Kırmızı mercan', horn_coral_block: 'Sarı mercan', dead_tube_coral_block: 'Ölü mercan',
  netherrack: 'Cehennem taşı', soul_sand: 'Ruh kumu', soul_soil: 'Ruh toprağı', basalt: 'Bazalt', smooth_basalt: 'Düz bazalt', magma: 'Magma',
  glowstone: 'Işıltaşı', obsidian: 'Obsidyen', crying_obsidian: 'Ağlayan obsidyen', nether_wart_block: 'Cehennem siğili', warped_wart_block: 'Çarpık siğil',
  shroomlight: 'Mantar lambası', sculk: 'Skalk', bedrock: 'Ana kaya',
  coal_ore: 'Kömür madeni', iron_ore: 'Demir madeni', copper_ore: 'Bakır madeni', gold_ore: 'Altın madeni', redstone_ore: 'Kızıltaş madeni',
  lapis_ore: 'Lapis madeni', diamond_ore: 'Elmas madeni', emerald_ore: 'Zümrüt madeni',
  short_grass: 'Ot', fern: 'Eğrelti', tall_grass: 'Uzun ot', large_fern: 'Büyük eğrelti', deadbush: 'Kuru çalı', bush: 'Çalı', firefly_bush: 'Ateşböceği çalısı',
  sweet_berry_bush: 'Böğürtlen çalısı', dandelion: 'Karahindiba', poppy: 'Gelincik', blue_orchid: 'Mavi orkide', allium: 'Süs soğanı', azure_bluet: 'Mavi yıldız',
  red_tulip: 'Kırmızı lale', orange_tulip: 'Turuncu lale', white_tulip: 'Beyaz lale', pink_tulip: 'Pembe lale', oxeye_daisy: 'Papatya', cornflower: 'Peygamber çiçeği',
  lily_of_the_valley: 'İnci çiçeği', torchflower: 'Meşale çiçeği', sunflower: 'Ayçiçeği', lilac: 'Leylak', rose_bush: 'Gül', pink_petals: 'Pembe yapraklar',
  leaf_litter: 'Kuru yapraklar', brown_mushroom: 'Kahverengi mantar', red_mushroom: 'Kırmızı mantar', vine: 'Sarmaşık', seagrass: 'Deniz otu',
  spore_blossom: 'Spor çiçeği', weeping_vines: 'Ağlayan sarmaşık',
  lantern: 'Fener', soul_lantern: 'Ruh feneri', torch: 'Meşale', campfire: 'Kamp ateşi', soul_campfire: 'Ruh ateşi', sea_lantern: 'Deniz feneri',
  ochre_froglight: 'Sarı kurbağa ışığı', verdant_froglight: 'Yeşil kurbağa ışığı', pearlescent_froglight: 'İnci kurbağa ışığı', redstone_lamp: 'Lamba',
  lit_pumpkin: 'Kabak feneri', crafting_table: 'Çalışma masası', furnace: 'Ocak', blast_furnace: 'Yüksek fırın', smoker: 'Tütsüleyici', barrel: 'Fıçı',
  chest: 'Sandık', bookshelf: 'Kitaplık', chiseled_bookshelf: 'Oymalı kitaplık', jukebox: 'Müzik kutusu', noteblock: 'Nota bloğu', loom: 'Dokuma tezgâhı',
  lodestone: 'Mıknatıs taşı', target: 'Hedef', tnt: 'Dinamit', ladder: 'Merdiven (tahta)', scaffolding: 'İskele', iron_chain: 'Zincir',
};
const EK: Record<string, string> = { stairs: 'merdiven', slab: 'yarım blok', wall: 'duvar' };

export function trName(entry: string): string {
  const n = entry.replace(/^minecraft:/, '').split('|')[0];
  if (AD[n]) return AD[n];
  for (const c of Object.keys(RENK).sort((a, b) => b.length - a.length)) {
    if (n.startsWith(c + '_') && RENKLI[n.slice(c.length + 1)]) return `${RENK[c]} ${RENKLI[n.slice(c.length + 1)]}`;
  }
  const deep = n.match(/^deepslate_(.+_ore)$/);
  if (deep && AD[deep[1]]) return AD[deep[1]] + ' (derin)';
  const strip = n.startsWith('stripped_');
  const m = n.replace(/^stripped_/, '');
  for (const w of Object.keys(AGAC).sort((a, b) => b.length - a.length)) {
    if (!m.startsWith(w + '_')) continue;
    const rest = m.slice(w.length + 1);
    if (AGAC_PARCA[rest]) return `${strip ? 'Soyulmuş ' + AGAC[w].toLocaleLowerCase('tr') : AGAC[w]} ${AGAC_PARCA[rest]}`;
  }
  const ek = n.match(/^(.+)_(stairs|slab|wall)$/);
  if (ek && AD[ek[1]]) return `${AD[ek[1]]} ${EK[ek[2]]}`;
  return n.replace(/_/g, ' ');
}
