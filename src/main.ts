import * as THREE from 'three';
import { WorldView } from './world/worldView';
import { PlayerController } from './player/controller';
import { InputManager } from './player/input';
import { Sky } from './env/sky';
import { Snow } from './env/snow';
import { AutoQuality, initialProfile, profileFor, type QualityProfile } from './env/quality';
import { mountSettingsPanel, type Settings } from './ui/settings';
import { FpsMeter } from './ui/fps';
import { runBench } from './bench';
import { Beams } from './env/beams';
import { LegoView } from './lego/legoView';
import { Portals } from './ui/portals';
import { BagLabels } from './lego/bagLabels';
import { BuildManager } from './lego/buildManager';
import { ShopUI } from './ui/shop';
import { Hand } from './lego/hand';
import { supabaseBuildStore } from './net/buildStore';
import { BuildMode, type BlockEdit } from './world/buildMode';
import { loadBlocks, saveBlock } from './net/blockStore';
import { exclusivePanels } from './ui/panels';
import { BUILD_AREA } from './world/edits';
import { Chat } from './ui/chat';
import { girisYap } from './ui/login';
import { mountAccountPanel } from './ui/account';
import { SupabaseTransport } from './net/chatTransport';
import { DunyaKanali } from './net/presence';
import { RemotePlayers } from './world/remotePlayers';
import { SesliSohbet } from './net/voice';
import { mountVoiceButton } from './ui/voiceButton';
import './style.css';
import { installCompat, isIPad } from './compat';

installCompat();

const canvas = document.getElementById('oyun') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 500);
camera.rotation.order = 'YXZ';
const sky = new Sky(scene, renderer);
const snow = new Snow(scene);
const fps = new FpsMeter();

const loading = document.createElement('div');
loading.className = 'yukleniyor';
loading.textContent = 'Köy yükleniyor…';
document.body.appendChild(loading);

const OLCUM = new URLSearchParams(location.search).has('olcum');
// giriş ekranı dünya yüklenirken açılır
// yerel geliştirme sunucusunda ?yerel ile giriş atlanır (yayındaki sürümde bu kod yok)
const YEREL = import.meta.env.DEV && new URLSearchParams(location.search).has('yerel');
const girisP = OLCUM || YEREL ? null : girisYap();

const world = new WorldView(scene, import.meta.env.BASE_URL);
world.night = sky.night;
world.onProgress = (d, t) => { loading.textContent = `Köy yükleniyor… %${Math.round((d / t) * 100)}`; };

const device = { touch: matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window || isIPad() || (import.meta.env.DEV && location.search.includes('dokunmatik')), minSide: Math.min(screen.width, screen.height), dpr: devicePixelRatio };
let settings: Settings;
let profile: QualityProfile;
let auto: AutoQuality | null = null;
let ready = false;
let lego: LegoView | null = null;
let baseFov = 75;

function applyProfile(p: QualityProfile) {
  const shadowsChanged = !profile || p.shadows !== profile.shadows || p.standardMaterial !== profile.standardMaterial;
  profile = p;
  renderer.setPixelRatio(Math.min(p.pixelRatio, Math.max(1, devicePixelRatio)));
  snow.setPixelRatio(renderer.getPixelRatio());
  world.viewDistance = p.viewChunks * 16;
  const fog = scene.fog as THREE.Fog;
  fog.far = world.viewDistance + 8;
  fog.near = world.viewDistance * 0.72; // sis yalnızca en uzaktaki parçaları yumuşatsın
  camera.far = world.viewDistance + 40;
  camera.updateProjectionMatrix();
  renderer.shadowMap.enabled = p.shadows;
  sky.sun.castShadow = p.shadows;
  if (p.shadows) {
    const sc = sky.sun.shadow;
    sc.mapSize.set(p.shadowMapSize, p.shadowMapSize);
    sc.map?.dispose();
    sc.map = null as unknown as THREE.WebGLRenderTarget;
    Object.assign(sc.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 200 });
    sc.camera.updateProjectionMatrix();
    sc.bias = -0.0005;
    sc.normalBias = 0.04;
  }
  if (shadowsChanged && ready) world.makeMaterials(p.standardMaterial);
  lego?.setQuality(p.standardMaterial, p.shadows);
  snow.setLevel(settings.snow, p.snowBudget);
}

let input: InputManager | null = null;
function applySettings(s: Settings) {
  settings = s;
  if (input) input.sensitivity = s.sensitivity;
  baseFov = s.fov;
  sky.setMode(s.day);
  fps.visible = s.showFps;
  const p = initialProfile(s.quality, device);
  auto = s.quality === 'otomatik' ? new AutoQuality(p) : null;
  applyProfile(p);
}

settings = mountSettingsPanel(localStorage, applySettings);
applySettings(settings);

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

world.load().then(async () => {
  ready = true;
  world.makeMaterials(profile.standardMaterial);
  if (girisP) loading.textContent = 'Giriş bekleniyor…';
  const ben = girisP ? await girisP : null;
  loading.remove();
  const beams = new Beams(scene, BUILD_AREA.beams, BUILD_AREA.groundY, sky.night);
  // LEGO parçaları köyden sonra gelir, yükleme beklenmez
  const lv = new LegoView(scene, renderer, import.meta.env.BASE_URL, sky.night);
  lv.setQuality(profile.standardMaterial, profile.shadows);
  const legoReady = lv.load().then(() => { lego = lv; return lv.build([]); });
  legoReady.catch((e) => console.warn('LEGO yüklenemedi', e));
  input = new InputManager(canvas);
  input.sensitivity = settings.sensitivity;
  input.yaw = world.spawnYaw;
  input.pitch = 0;
  if (input.touch) document.body.classList.add('dokunmatik-cihaz');
  const chatIn = input;
  const remote = new RemotePlayers(scene);
  let ses: SesliSohbet | null = null;
  const fwd = new THREE.Vector3();
  let kanal: DunyaKanali | null = null;
  /** oyunda olan öteki oyuncular (ortak sette boştaki torbalar için) */
  const cevrimici = new Set<string>();
  /** Tab listesi için: oyundaki öteki oyuncuların adı ve rengi */
  const kisiler = new Map<string, { id: string; ad: string; renk: string }>();
  let builds: BuildManager | null = null;
  // Yönetici haritayı sıfırlayınca: bu cihazdaki kayıtları da sil, sayfayı yenile
  const haritaSifirlandi = (ne: string) => {
    if (ne !== 'blok') for (const k of Object.keys(localStorage)) if (k.startsWith('lego-yapim2-')) localStorage.removeItem(k);
    if (ne !== 'lego') localStorage.removeItem('bloklar-yerel');
    setTimeout(() => location.reload(), 300);
  };
  addEventListener('harita-sifirlandi', (e) => {
    const ne = (e as CustomEvent<string>).detail;
    void Promise.resolve(kanal?.sifirlaGonder(ne)).finally(() => haritaSifirlandi(ne));
  });
  if (ben) {
    mountAccountPanel(ben);
    kanal = new DunyaKanali(ben);
    const k = kanal;
    const setKar = () => { k.karakter = localStorage.getItem('karakter') === 'kiz' ? 'kiz' : 'erkek'; };
    setKar();
    addEventListener('karakter', setKar);
    kanal.onKatildi = (k) => { remote.katildi(k); cevrimici.add(k.id); kisiler.set(k.id, k); builds?.setOnline(k.id, true); };
    kanal.onAyrildi = (id) => { remote.ayrildi(id); void ses?.receive({ from: id, t: 'hosca' }); cevrimici.delete(id); kisiler.delete(id); builds?.setOnline(id, false); };
    // bilgisayarda Tab basılıyken: oyuncular ve pingleri
    if (!input.touch) {
      const k4 = kanal;
      void import('./ui/oyuncuListesi').then(({ mountOyuncuListesi }) => mountOyuncuListesi(
        () => [{ id: ben.id, ad: ben.ad, renk: ben.renk, ben: true, ping: k4.sunucuPing }, ...[...kisiler.values()].map((k) => ({ ...k, ben: false, ping: k4.pingler.get(k.id) ?? null }))],
        () => k4.pingOlc(),
      ));
    }
    kanal.onKonum = (k) => remote.konum(k, performance.now());
    kanal.onSifirla = (ne) => haritaSifirlandi(ne);
    const k2 = kanal;
    ses = new SesliSohbet(ben.id, (m) => k2.sesGonder(m));
    kanal.onSes = (m) => void ses?.receive(m);
    // Müzik (Spotify): Egemen'in Spotify uygulaması (istemci kimliği gizli değildir; .env ile değiştirilebilir)
    const spotifyId = (import.meta.env.VITE_SPOTIFY_CLIENT_ID as string | undefined) || 'ba3773a59bed409d968ea3ca69a7beb7';
    if (spotifyId) {
      const k3 = kanal;
      void import('./music/music').then(async ({ Muzik }) => {
        const { mountMusicIsland } = await import('./ui/musicIsland');
        const { supabaseJetonDeposu } = await import('./music/ortakJeton');
        const muzik = new Muzik(spotifyId, { id: ben.id, ad: ben.ad }, (m) => k3.muzikGonder(m), supabaseJetonDeposu);
        k3.onMuzik = (m) => muzik.receive(m);
        k3.onYeniGelen = () => muzik.announceShared();
        mountMusicIsland(muzik);
        await muzik.init();
      });
    }
    // Sesli sohbet düğmesi şimdilik kapalı: bağlantı kuruluyor ama ses duyulmuyor (altyapı yerinde duruyor)
    void mountVoiceButton;
  }
  const chat = ben ? new Chat({
    touch: input.touch,
    name: () => ben.ad,
    transport: new SupabaseTransport(),
    onOpenChange: (open) => {
      chatIn.setEnabled(!open);
      if (!open && !chatIn.touch) chatIn.lock();
    },
  }) : null;
  if (kanal && chat) {
    // "oyuna katıldı / ayrıldı" duyuruları. Açılışta zaten içeride olanlar için duyuru yok;
    // bağlantı kısa kopup geri gelince yanlış "ayrıldı" çıkmasın diye ayrılış 6 sn bekletilir.
    const basla = performance.now();
    const icerde = new Map<string, string>();
    const gidiyor = new Map<string, number>();
    const katil = kanal.onKatildi, ayril = kanal.onAyrildi;
    kanal.onKatildi = (k) => {
      katil(k);
      const bekleyen = gidiyor.get(k.id);
      if (bekleyen) { clearTimeout(bekleyen); gidiyor.delete(k.id); return; }
      if (!icerde.has(k.id) && performance.now() - basla > 4000) chat.system(`${k.ad} oyuna katıldı`);
      icerde.set(k.id, k.ad);
    };
    kanal.onAyrildi = (id) => {
      ayril(id);
      if (gidiyor.has(id)) return;
      gidiyor.set(id, window.setTimeout(() => {
        gidiyor.delete(id);
        const ad = icerde.get(id);
        icerde.delete(id);
        if (ad) chat.system(`${ad} oyundan ayrıldı`);
      }, 6000));
    };
  }
  if (import.meta.env.DEV && new URLSearchParams(location.search).get('muzik') === 'demo') void import('./music/demo').then((d) => d.startDemo());
  const cross = document.createElement('div');
  cross.className = 'nisangah';
  cross.innerHTML = '<svg viewBox="0 0 26 26" width="26" height="26"><g stroke="#111" stroke-width="3" stroke-linecap="round"><path d="M13 3v6M13 17v6M3 13h6M17 13h6"/></g></svg>';
  document.body.appendChild(cross);
  const inp = input;
  const coord = document.createElement('div');
  coord.className = 'koordinat';
  document.body.appendChild(coord);
  const YON = ['Kuzey', 'Kuzeybatı', 'Batı', 'Güneybatı', 'Güney', 'Güneydoğu', 'Doğu', 'Kuzeydoğu'];
  let coordT = 0;
  const boxesAt = (x: number, y: number, z: number) => {
    const a = world.boxesAt(x, y, z);
    const b = lego ? lego.cells.at(x, y, z) : [];
    return b.length ? a.concat(b) : a;
  };
  const player = new PlayerController({ boxesAt, spawn: world.spawn, minY: world.bounds.min.y - 5 });
  const portals = new Portals(scene, camera, canvas, (p) => {
    player.teleport({ x: p.to.x, y: p.to.y, z: p.to.z });
    chatIn.yaw = p.to.yaw;
    chatIn.pitch = 0;
  });
  // Yapı modu: blok koy/kır, herkese gider, Supabase'te saklanır
  const buildHooks = {
    canvas, touch: chatIn.touch,
    locked: () => document.pointerLockElement === canvas,
    player: () => player.position,
    send: (e: BlockEdit) => { kanal?.blokGonder(e); void saveBlock(e, ben?.id ?? null); },
    onToggle: (_on: boolean) => {},
    setOpen: (open: boolean) => {
      chatIn.setEnabled(!open);
      if (open) document.exitPointerLock?.();
      else if (!chatIn.touch) chatIn.lock();
    },
  };
  const buildMode = new BuildMode(world, camera, scene, buildHooks, import.meta.env.BASE_URL + 'textures/atlas.png?v=' + __VERI__, world.atlasJson!);
  if (kanal) kanal.onBlok = (e) => buildMode.apply(e);
  Object.assign(window, { buildMode });
  void loadBlocks(!!ben).then((list) => { for (const e of list) buildMode.apply(e); });
  // Mağaza ve yapım: herkes kendi setini yapar, Supabase kanalıyla öteki de görür
  let tickBuild = () => {};
  legoReady.then(async () => {
    const bm = new BuildManager(lv, import.meta.env.BASE_URL, ben?.id ?? 'yerel', (s) => kanal?.yapimGonder(s), [], ben ? supabaseBuildStore : null, ben?.ad ?? '');
    if (kanal) kanal.onYapim = (s) => bm.receive(s);
    const labels = new BagLabels(scene);
    bm.onLabels = (l) => labels.set(l);
    await bm.init();
    builds = bm;
    if (kanal) bm.kanalAcik(cevrimici);
    const hand = new Hand(scene, lv, bm, world.boxesAt);
    buildMode.hooks.onToggle = (on) => { hand.hidden = on; };
    const ui = new ShopUI(bm, lv, hand, {
      touch: chatIn.touch,
      canvas,
      locked: () => document.pointerLockElement === canvas,
      goTo: (o) => { player.teleport({ x: o.x, y: Math.max(0, o.y), z: o.z + 5 }); chatIn.yaw = 0; chatIn.pitch = -0.4; },
      setOpen: (open) => {
        chatIn.setEnabled(!open);
        if (open) document.exitPointerLock?.();
        else if (!chatIn.touch) chatIn.lock();
      },
    });
    tickBuild = () => { hand.update(camera); ui.frame(); };
    Object.assign(window, { hand });
  }).catch((e) => console.warn('Mağaza yüklenemedi', e));
  exclusivePanels();
  Object.assign(window, { getBuilds: () => builds, world, player, input, sky, snow, renderer, profileFor, applyProfile, scene, camera, getLego: () => lego });
  if (OLCUM) {
    const out = document.createElement('pre');
    out.className = 'olcum';
    out.textContent = 'Ölçülüyor…';
    document.body.appendChild(out);
    const sp = world.spawn;
    runBench({
      renderer, scene, camera, applyProfile,
      update: () => { sky.update(new Date(), camera); world.update(camera); },
      spots: [
        { name: 'meydan', pos: new THREE.Vector3(sp.x, sp.y + 1.6, sp.z), yaw: 0 },
        { name: 'köy kenarı', pos: new THREE.Vector3(world.bounds.min.x + 40, sp.y + 8, world.bounds.min.z + 40), yaw: -Math.PI * 0.75 },
      ],
    }).then((t) => { out.textContent = t + `\n\n${navigator.userAgent}\ndpr ${devicePixelRatio}, ekran ${innerWidth}x${innerHeight}`; (window as unknown as { olcum: string }).olcum = t; });
    return;
  }
  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const ms = now - last;
    last = now;
    const dt = ms / 1000;
    inp.flying = player.flying;
    player.update(dt, inp.read());
    coordT += dt;
    if (coordT > 0.15) {
      coordT = 0;
      const p = player.position, a = ((player.yaw % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      coord.textContent = `X ${Math.floor(p.x)}  Y ${Math.floor(p.y)}  Z ${Math.floor(p.z)}  ${YON[Math.round(a / (Math.PI / 4)) % 8]}${player.flying ? '  · uçuyor' : ''}`;
    }
    // koşarken FOV hafifçe açılır
    const want = baseFov + (player.sprinting ? 8 : 0);
    if (Math.abs(camera.fov - want) > 0.05) { camera.fov += (want - camera.fov) * Math.min(1, dt * 10); camera.updateProjectionMatrix(); }
    const e = player.eye();
    camera.position.set(e.x, e.y, e.z);
    camera.rotation.set(player.pitch, player.yaw, 0);
    sky.update(new Date(), camera);
    snow.update(dt, camera);
    beams.update(dt);
    lego?.update();
    portals.update(performance.now() / 1000);
    tickBuild();
    buildMode.update();
    remote.update(dt, now);
    if (ses?.on) {
      camera.getWorldDirection(fwd);
      ses.update({ x: camera.position.x, y: camera.position.y, z: camera.position.z, fx: fwd.x, fy: fwd.y, fz: fwd.z }, (id) => remote.positionOf(id));
      remote.setSpeaking(ses.speaking());
    }
    kanal?.konumGonder(now, player.position.x, player.position.y, player.position.z, player.yaw, player.flying);
    world.update(camera);
    renderer.render(scene, camera);
    fps.frame(ms, auto ? ` · oto ${profile.pixelRatio}x/${profile.viewChunks}` : '');
    if (auto && document.visibilityState === 'visible') { const np = auto.sample(ms); if (np) applyProfile(np); }
  });
});
