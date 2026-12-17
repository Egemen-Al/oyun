// Blok kayıtları: Minecraft blok adını (palet girdisi) bizim çizim tanımımıza çevirir.
// Doku adları: "e/..." Egemen'in pack'inden, "c/..." Claude'un çizdiği (onay bekler), "eksik" bilinmeyen.

export type Shape =
  | 'none' | 'cube' | 'cross' | 'slab' | 'stairs' | 'fence' | 'wall' | 'pane'
  | 'layer' | 'door' | 'lantern' | 'torch' | 'campfire' | 'liquid';

export interface BlockDef {
  shape: Shape;
  tex: { top: string; side: string; bottom: string };
  solid: boolean;
  transparent: boolean;
  cutout: boolean;
  light: number;
  /** layer: yükseklik (0-1); slab/stairs: üst yarı mı; stairs: yön 0=+x 1=-x 2=+z 3=-z; sameCull: aynı blokla arası çizilmez */
  params?: { height?: number; top?: boolean; facing?: number };
}

const COLORS = ['white', 'light_gray', 'gray', 'black', 'brown', 'red', 'orange', 'yellow', 'lime', 'green', 'cyan', 'light_blue', 'blue', 'purple', 'magenta', 'pink'];
const WOODS = ['oak', 'spruce', 'birch', 'dark_oak', 'mangrove', 'cherry', 'pale_oak', 'acacia', 'jungle', 'bamboo', 'crimson', 'warped'];

const NONE = new Set([
  'air', 'barrier', 'structure_void', 'light_block', 'command_block', 'chain_command_block', 'repeating_command_block',
  'piston_arm_collision', 'redstone_wire', 'lever', 'tripwire', 'frame', 'glow_frame', 'wall_banner', 'standing_banner',
  'wall_sign', 'standing_sign', 'spruce_wall_sign', 'powered_comparator', 'unpowered_comparator', 'daylight_detector',
  'daylight_detector_inverted', 'redstone_torch',
]);

const LIGHT: Record<string, number> = {
  lantern: 15, soul_lantern: 10, copper_lantern: 14, torch: 14, copper_torch: 14, campfire: 15, soul_campfire: 10,
  sea_lantern: 15, ochre_froglight: 15, pearlescent_froglight: 15, verdant_froglight: 15, shroomlight: 15,
  lit_redstone_lamp: 15, lit_pumpkin: 15, beacon: 15, magma: 3, glowstone: 15, end_rod: 14,
};

const CROSS = new Set([
  'poppy', 'dandelion', 'lily_of_the_valley', 'cornflower', 'allium', 'azure_bluet', 'blue_orchid', 'oxeye_daisy',
  'orange_tulip', 'pink_tulip', 'red_tulip', 'white_tulip', 'fern', 'short_grass', 'tall_grass', 'large_fern', 'lilac',
  'rose_bush', 'sunflower', 'peony', 'vine', 'deadbush', 'bush', 'firefly_bush', 'sweet_berry_bush', 'torchflower',
  'seagrass', 'spore_blossom', 'weeping_vines', 'resin_clump', 'sculk_vein', 'brown_mushroom', 'red_mushroom',
  'oak_sapling', 'spruce_sapling', 'birch_sapling', 'jungle_sapling', 'acacia_sapling', 'dark_oak_sapling', 'cherry_sapling',
  'iron_chain', 'waxed_copper_chain', 'waxed_oxidized_copper_chain', 'ladder', 'scaffolding',
]);

// Egemen'in pack'inde olan dokular (dosya yolu, .png'siz)
const EGEMEN_PLANTS: Record<string, string> = {
  poppy: 'block/poppy', dandelion: 'block/dandelion', lily_of_the_valley: 'block/lily_of_the_valley', cornflower: 'block/cornflower',
  allium: 'block/allium', azure_bluet: 'block/azure_bluet', blue_orchid: 'block/blue_orchid', oxeye_daisy: 'block/oxeye_daisy',
  orange_tulip: 'block/orange_tulip', pink_tulip: 'block/pink_tulip', red_tulip: 'block/red_tulip', white_tulip: 'block/white_tulip',
  fern: 'block/fern', short_grass: 'short_grass/grass', vine: 'block/vine',
  oak_sapling: 'block/oak_sapling', spruce_sapling: 'block/spruce_sapling', birch_sapling: 'block/birch_sapling',
  jungle_sapling: 'block/jungle_sapling', acacia_sapling: 'block/acacia_sapling', dark_oak_sapling: 'block/dark_oak_sapling',
  cherry_sapling: 'block/cherry_sapling',
};
const EGEMEN_DOUBLE: Record<string, [string, string]> = {
  tall_grass: ['block/tall_grass_bottom', 'block/tall_grass_top'],
  large_fern: ['block/large_fern_bottom', 'block/large_fern_top'],
  lilac: ['block/lilac_bottom', 'block/lilac_top'],
  rose_bush: ['block/rose_bush_bottom', 'block/rose_bush_top'],
  sunflower: ['block/sunflower_bottom', 'block/sunflower_top'],
};
const EGEMEN_LEAVES = new Set(['oak', 'spruce', 'birch', 'dark_oak', 'jungle', 'acacia', 'cherry', 'mangrove']);

// Malzeme adı → Claude dokusu. Aynı ad tools/textures/materials.json'da tanımlı.
const STONE_ALIASES: Record<string, string> = {
  stone_brick: 'stone_bricks', brick: 'bricks', brick_block: 'bricks', mud_brick: 'mud_bricks', nether_brick: 'nether_bricks',
  red_nether_brick: 'red_nether_bricks', normal_stone: 'stone', deepslate_tile: 'deepslate_tiles', deepslate_brick: 'deepslate_bricks',
  cracked_deepslate_bricks: 'deepslate_bricks', cracked_deepslate_tiles: 'deepslate_tiles', polished_blackstone_brick: 'polished_blackstone_bricks',
  smooth_red_sandstone: 'red_sandstone', smooth_sandstone: 'sandstone', quartz: 'quartz_block', smooth_quartz: 'smooth_quartz',
  cobbled_deepslate: 'cobbled_deepslate', dark_prismarine: 'dark_prismarine',
  hardened_clay: 'terracotta', purpur: 'purpur_block', stone_slab: 'smooth_stone', light_weighted: 'gold_block', heavy_weighted: 'iron_block',
};

const MISC: Record<string, { top: string; side?: string; bottom?: string }> = {
  bookshelf: { top: 'planks_oak', side: 'bookshelf' }, chiseled_bookshelf: { top: 'planks_oak', side: 'bookshelf' },
  crafting_table: { top: 'crafting_table_top', side: 'crafting_table' }, furnace: { top: 'furnace_top', side: 'furnace' },
  smoker: { top: 'furnace_top', side: 'smoker' }, dispenser: { top: 'furnace_top', side: 'furnace' }, observer: { top: 'furnace_top', side: 'furnace' },
  barrel: { top: 'barrel_top', side: 'barrel' }, chest: { top: 'chest', side: 'chest' }, waxed_oxidized_copper_chest: { top: 'copper_oxidized' },
  waxed_weathered_copper_chest: { top: 'copper_weathered' }, hay_block: { top: 'hay_top', side: 'hay' },
  carved_pumpkin: { top: 'pumpkin_top', side: 'pumpkin_face' }, lit_pumpkin: { top: 'pumpkin_top', side: 'pumpkin_face_lit' },
  jukebox: { top: 'jukebox_top', side: 'planks_dark_oak' }, noteblock: { top: 'note_block' }, loom: { top: 'planks_birch', side: 'loom_side' },
  composter: { top: 'planks_spruce' }, beehive: { top: 'planks_oak' }, bee_nest: { top: 'hay_top', side: 'hay' },
  decorated_pot: { top: 'terracotta' }, flower_pot: { top: 'terracotta' }, cauldron: { top: 'iron_block' }, anvil: { top: 'iron_block' },
  hopper: { top: 'iron_block' }, grindstone: { top: 'stone' }, bell: { top: 'gold_block' }, piston: { top: 'planks_oak', side: 'cobblestone' },
  target: { top: 'target' }, redstone_lamp: { top: 'redstone_lamp' }, lit_redstone_lamp: { top: 'redstone_lamp_lit' },
  beacon: { top: 'glass' }, tinted_glass: { top: 'tinted_glass' }, sniffer_egg: { top: 'terracotta_green' }, dragon_egg: { top: 'obsidian' },
  heavy_core: { top: 'iron_block' }, copper_golem_statue: { top: 'copper' }, waxed_copper_golem_statue: { top: 'copper' },
  waxed_exposed_copper_golem_statue: { top: 'copper_exposed' }, waxed_oxidized_copper_golem_statue: { top: 'copper_oxidized' },
  waxed_weathered_copper_golem_statue: { top: 'copper_weathered' }, weathered_copper_golem_statue: { top: 'copper_weathered' },
  piglin_head: { top: 'terracotta_pink' }, lightning_rod: { top: 'copper' }, waxed_lightning_rod: { top: 'copper' },
  waxed_weathered_lightning_rod: { top: 'copper_weathered' }, bed: { top: 'wool_red' }, slime: { top: 'slime' },
  magma: { top: 'magma' }, nether_wart_block: { top: 'nether_wart' }, red_mushroom_block: { top: 'mushroom_red' },
  dried_kelp_block: { top: 'dried_kelp' }, dripstone_block: { top: 'dripstone' }, moss_block: { top: 'moss' },
  tube_coral_block: { top: 'coral_blue' }, dead_tube_coral_block: { top: 'coral_dead' }, bamboo_mosaic: { top: 'planks_bamboo' },
  copper_grate: { top: 'copper' }, exposed_copper_grate: { top: 'copper_exposed' }, oxidized_copper_grate: { top: 'copper_oxidized' },
  weathered_copper_grate: { top: 'copper_weathered' }, raw_gold_block: { top: 'gold_block' }, lodestone: { top: 'lodestone_top', side: 'lodestone' },
  mud: { top: 'mud' }, packed_mud: { top: 'packed_mud' }, sand: { top: 'sand' }, bedrock: { top: 'bedrock' },
  ice: { top: 'ice' }, packed_ice: { top: 'packed_ice' }, blue_ice: { top: 'blue_ice' },
  coal_block: { top: 'coal_block' }, redstone_block: { top: 'redstone_block' }, lapis_block: { top: 'lapis_block' },
  scaffolding: { top: 'scaffolding' }, ladder: { top: 'ladder' }, iron_chain: { top: 'chain' },
  waxed_copper_chain: { top: 'chain_copper' }, waxed_oxidized_copper_chain: { top: 'chain_copper_oxidized' },
  deepslate: { top: 'deepslate_top', side: 'deepslate' }, basalt: { top: 'basalt_top', side: 'basalt' }, polished_basalt: { top: 'basalt_top', side: 'basalt' },
  purpur_pillar: { top: 'purpur_block', side: 'purpur_pillar' }, quartz_pillar: { top: 'chiseled_quartz', side: 'quartz_pillar' },
  pumpkin: { top: 'pumpkin_top', side: 'pumpkin_side' }, melon_block: { top: 'melon_top', side: 'melon' },
  bone_block: { top: 'bone_block_top', side: 'bone_block' }, honeycomb_block: { top: 'honeycomb' }, brown_mushroom_block: { top: 'mushroom_brown' },
  mushroom_stem: { top: 'mushroom_stem' }, brain_coral_block: { top: 'coral_brain' }, bubble_coral_block: { top: 'coral_bubble' },
  fire_coral_block: { top: 'coral_fire' }, horn_coral_block: { top: 'coral_horn' }, warped_wart_block: { top: 'warped_wart' },
  tnt: { top: 'tnt_top', side: 'tnt_side' }, snow_block: { top: 'snow_block' }, pale_moss_block: { top: 'pale_moss' },
  blast_furnace: { top: 'furnace_top', side: 'blast_furnace' }, cut_copper: { top: 'copper_cut' }, chiseled_copper: { top: 'copper_cut' },
  sandstone: { top: 'sandstone_top', side: 'sandstone' }, chiseled_quartz_block: { top: 'chiseled_quartz' },
};

const STONES = new Set([
  'stone', 'cobblestone', 'mossy_cobblestone', 'andesite', 'polished_andesite', 'diorite', 'polished_diorite', 'granite',
  'polished_granite', 'cobbled_deepslate', 'deepslate_tiles', 'deepslate_bricks', 'polished_deepslate', 'polished_blackstone',
  'polished_blackstone_bricks', 'tuff', 'smooth_stone', 'stone_bricks', 'chiseled_stone_bricks', 'bricks', 'mud_bricks',
  'nether_bricks', 'red_nether_bricks', 'quartz_block', 'smooth_quartz', 'sandstone', 'red_sandstone', 'dark_prismarine',
  'iron_block', 'gold_block', 'diamond_block', 'emerald_block', 'netherite_block', 'sea_lantern', 'ochre_froglight',
  'pearlescent_froglight', 'verdant_froglight', 'shroomlight', 'glass', 'obsidian', 'terracotta',
  // yapı modu için eklenenler
  'mossy_stone_bricks', 'cracked_stone_bricks', 'chiseled_deepslate', 'polished_tuff', 'tuff_bricks', 'chiseled_tuff', 'cut_sandstone',
  'chiseled_sandstone', 'red_sand', 'gravel', 'clay', 'prismarine', 'prismarine_bricks', 'end_stone', 'end_stone_bricks', 'purpur_block',
  'quartz_bricks', 'chiseled_quartz', 'resin_bricks', 'resin_block', 'raw_iron_block', 'raw_copper_block', 'amethyst_block', 'netherrack',
  'soul_sand', 'soul_soil', 'smooth_basalt', 'blackstone', 'glowstone', 'crying_obsidian', 'calcite', 'sculk', 'sponge',
  'coal_ore', 'iron_ore', 'copper_ore', 'gold_ore', 'redstone_ore', 'lapis_ore', 'diamond_ore', 'emerald_ore',
  'deepslate_coal_ore', 'deepslate_iron_ore', 'deepslate_copper_ore', 'deepslate_gold_ore', 'deepslate_redstone_ore',
  'deepslate_lapis_ore', 'deepslate_diamond_ore', 'deepslate_emerald_ore',
]);

function c(m: string) { return 'c/' + m; }
function e(p: string) { return 'e/' + p; }
function all(t: string) { return { top: t, side: t, bottom: t }; }

export function blockState(entry: string): Record<string, string> {
  const i = entry.indexOf('|');
  const out: Record<string, string> = {};
  if (i < 0) return out;
  for (const kv of entry.slice(i + 1).split(',')) {
    const [k, v] = kv.split('=');
    if (k) out[k] = v ?? '';
  }
  return out;
}

function def(shape: Shape, tex: BlockDef['tex'], o: Partial<BlockDef> = {}): BlockDef {
  const solidShapes: Shape[] = ['cube', 'slab', 'stairs', 'fence', 'wall', 'pane', 'door'];
  return {
    shape, tex,
    solid: o.solid ?? solidShapes.includes(shape),
    transparent: o.transparent ?? false,
    cutout: o.cutout ?? (shape === 'cross' || shape === 'lantern' || shape === 'torch' || shape === 'campfire'),
    light: o.light ?? 0,
    params: o.params,
  };
}

function woodOf(n: string): string | undefined {
  return [...WOODS].sort((a, b) => b.length - a.length).find((w) => n === w || n.startsWith(w + '_'));
}
function colorOf(n: string): string | undefined {
  return [...COLORS].sort((a, b) => b.length - a.length).find((col) => n.startsWith(col + '_'));
}

// Bir malzeme (şekil soneki atılmış ad) için dokular; bulunamazsa undefined.
function materialTex(m: string): BlockDef['tex'] | undefined {
  if (!MISC[m]) m = m.replace(/^waxed_/, '').replace(/(^|_)double_/, '$1');
  if (STONE_ALIASES[m]) m = STONE_ALIASES[m];
  if (m === 'snow' || m === 'powder_snow' || m === 'snow_layer') return all(e('grass_block/grass_block_top'));
  if (m === 'grass_block') return { top: e('grass_block/grass_block_top'), side: e('grass_block/grass_block_snow'), bottom: e('block/dirt') };
  if (m === 'dirt') return all(e('block/dirt'));
  if (m === 'coarse_dirt') return all(e('block/coarse_dirt'));
  if (m === 'rooted_dirt') return all(e('block/rooted_dirt'));
  if (m === 'podzol') return { top: e('block/coarse_dirt'), side: e('block/podzol_side'), bottom: e('block/dirt') };
  if (m === 'mycelium') return { top: e('block/coarse_dirt'), side: e('block/mycelium_side'), bottom: e('block/dirt') };
  if (m === 'grass_path' || m === 'dirt_path') return { top: c('dirt_path_top'), side: e('block/dirt_path_side'), bottom: e('block/dirt') };
  if (m.endsWith('_leaves')) {
    const w = m.slice(0, -7);
    const lw = EGEMEN_LEAVES.has(w) ? w : 'oak';
    return { top: e(`${lw}_leaves/${lw}_leaves_top`), side: e(`${lw}_leaves/${lw}_leaves_side`), bottom: e(`${lw}_leaves/${lw}_leaves`) };
  }
  if (MISC[m]) {
    const x = MISC[m];
    return { top: c(x.top), side: c(x.side ?? x.top), bottom: c(x.bottom ?? x.top) };
  }
  if (STONES.has(m)) return all(c(m));
  if (m.startsWith('copper') || m.startsWith('cut_copper') || /^(exposed|weathered|oxidized)_(cut_)?copper/.test(m)) {
    const ox = (m.match(/^(exposed|weathered|oxidized)/) || [])[1];
    return all(c(ox ? 'copper_' + ox : 'copper'));
  }
  const col = colorOf(m);
  if (col) {
    const rest = m.slice(col.length + 1);
    if (rest === 'wool' || rest === 'carpet' || rest === 'shulker_box' || rest === 'bed') return all(c('wool_' + col));
    if (rest === 'concrete' || rest === 'concrete_powder') return all(c('concrete_' + col));
    if (rest === 'terracotta') return all(c('terracotta_' + col));
    if (rest === 'glazed_terracotta') return all(c('glazed_' + col));
    if (rest === 'stained_glass' || rest === 'stained_glass_pane') return all(c('glass_' + col));
  }
  const w = woodOf(m.replace(/^stripped_/, ''));
  if (w) {
    const stripped = m.startsWith('stripped_');
    const rest = m.replace(/^stripped_/, '').slice(w.length + 1);
    if (rest === 'log' || rest === 'stem') return { top: c('logtop_' + w), side: c((stripped ? 'stripped_' : 'log_') + w), bottom: c('logtop_' + w) };
    if (rest === 'wood' || rest === 'hyphae') return all(c((stripped ? 'stripped_' : 'log_') + w));
    return all(c('planks_' + w));
  }
  if (m === 'wooden' || m === 'trapdoor' || m === 'fence_gate' || m === 'door') return all(c('planks_oak'));
  if (m === 'glass_pane') return all(c('glass'));
  if (m === 'iron' || m === 'iron_bars' || m === 'iron_trapdoor') return all(c('iron_bars'));
  if (m === 'copper_bars') return all(c('copper'));
  if (m === 'oxidized_copper_bars') return all(c('copper_oxidized'));
  return undefined;
}

const SUFFIXES: [string, Shape][] = [
  ['_double_slab', 'cube'], ['_slab', 'slab'], ['_stairs', 'stairs'], ['_fence_gate', 'fence'], ['_fence', 'fence'],
  ['_wall', 'wall'], ['_pane', 'pane'], ['_bars', 'pane'], ['_carpet', 'layer'], ['_trapdoor', 'layer'], ['_door', 'door'],
  ['_pressure_plate', 'layer'], ['_button', 'none'], ['_shelf', 'slab'],
];

export function resolveBlock(entry: string): BlockDef {
  const name = entry.split('|')[0].replace(/^minecraft:/, '');
  const st = blockState(entry);
  if (NONE.has(name) || name.startsWith('light_block')) return def('none', all('hava'), { solid: false });

  if (name === 'water') return def('liquid', all(c('water')), { solid: false, transparent: true });
  if (name === 'snow_layer') return def('layer', all(e('grass_block/grass_block_top')), { solid: false, params: { height: (Number(st.height ?? 0) + 1) / 8 } });
  if (name === 'moss_carpet') return def('layer', all(c('moss')), { solid: false, params: { height: 1 / 16 } });
  if (name === 'leaf_litter') return def('layer', all(c('leaf_litter')), { solid: false, cutout: true, params: { height: 1 / 16 } });
  if (name === 'pink_petals') return def('layer', all(c('pink_petals')), { solid: false, cutout: true, params: { height: 1 / 16 } });
  if (name === 'lantern' || name === 'soul_lantern' || name.endsWith('copper_lantern')) return def('lantern', all(c(name.includes('soul') ? 'lantern_soul' : 'lantern')), { light: name.includes('soul') ? 10 : 15 });
  if (name === 'torch' || name === 'copper_torch') return def('torch', all(c('torch')), { light: 14, solid: false });
  if (name === 'campfire' || name === 'soul_campfire') return def('campfire', all(c('campfire')), { light: LIGHT[name], solid: false });

  if (CROSS.has(name)) {
    let t: string;
    if (EGEMEN_DOUBLE[name]) t = e(EGEMEN_DOUBLE[name][st.upper_block_bit === '1' ? 1 : 0]);
    else if (EGEMEN_PLANTS[name]) t = e(EGEMEN_PLANTS[name]);
    else t = c(MISC[name]?.top ?? name);
    const climb = name === 'ladder' || name === 'scaffolding';
    return def('cross', all(t), { solid: climb && name === 'scaffolding', cutout: true });
  }

  for (const [suf, shape] of SUFFIXES) {
    if (name.endsWith(suf)) {
      const base = name.slice(0, -suf.length);
      const tex = materialTex(base) ?? materialTex(base + 's') ?? materialTex(base + '_planks');
      if (!tex) break;
      const isGlass = /glass/.test(name);
      const params: BlockDef['params'] = {
        top: st['minecraft:vertical_half'] === 'top' || st.top_slot_bit === '1' || st.upside_down_bit === '1',
        facing: Number(st.weirdo_direction ?? 0),
        height: suf === '_trapdoor' ? 3 / 16 : 1 / 16,
      };
      return def(shape, tex, { transparent: isGlass, cutout: shape === 'pane' && !isGlass, solid: shape !== 'none' && shape !== 'layer' ? undefined : false, params });
    }
  }

  const tex = materialTex(name);
  if (!tex) return def('cube', all('eksik'));
  if (name.endsWith('_leaves')) return def('cube', tex, { cutout: true });
  const transparent = /glass|^ice$|^beacon$/.test(name) && name !== 'tinted_glass';
  return def('cube', tex, { transparent, light: LIGHT[name] ?? 0 });
}

export function texturesUsed(palette: string[]): Set<string> {
  const s = new Set<string>();
  for (const p of palette) {
    const b = resolveBlock(p);
    if (b.shape === 'none') continue;
    s.add(b.tex.top); s.add(b.tex.side); s.add(b.tex.bottom);
  }
  return s;
}
