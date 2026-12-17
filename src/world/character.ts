// Oyuncu karakterleri: kışlık giyinmiş, köşeli iki karakter (kız ve erkek), yürüme/koşma/uçma hareketleriyle.
import * as THREE from 'three';

export type Karakter = 'kiz' | 'erkek';

export interface CharacterRig {
  group: THREE.Group;
  /** hız (blok/sn, yatay), uçuyor mu */
  animate(dt: number, speed: number, flying: boolean): void;
}

const box = (w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
};

/** kol/bacak: dönme noktası üst uçta */
function limb(w: number, h: number, d: number, mat: THREE.Material, foot?: THREE.Material) {
  const pivot = new THREE.Group();
  pivot.add(box(w, h, d, mat, 0, -h / 2, 0));
  if (foot) pivot.add(box(w + 0.03, 0.14, d + 0.08, foot, 0, -h + 0.07, -0.03));
  return pivot;
}

export function makeCharacter(kind: Karakter, renk: string): CharacterRig {
  const g = new THREE.Group();
  const m = (color: string, rough = 0.6) => new THREE.MeshStandardMaterial({ color, roughness: rough });
  const skin = m(kind === 'kiz' ? '#f2c9a5' : '#e8b98f');
  const coat = m(renk, 0.5);
  const pants = m(kind === 'kiz' ? '#3b3550' : '#2d3a55');
  const boots = m(kind === 'kiz' ? '#f4efe8' : '#4a3326');
  const hair = m(kind === 'kiz' ? '#5a3422' : '#2b1d14', 0.8);
  const hat = m(kind === 'kiz' ? '#e9e4f2' : '#c43b3b', 0.9);
  const scarf = m(kind === 'kiz' ? '#d9567a' : '#f0e6d2', 0.9);
  const dark = m('#1b1b24', 0.3);

  // bacaklar (kalça 0.8)
  const legL = limb(0.22, 0.8, 0.24, pants, boots), legR = limb(0.22, 0.8, 0.24, pants, boots);
  legL.position.set(-0.13, 0.8, 0);
  legR.position.set(0.13, 0.8, 0);
  // gövde
  const body = new THREE.Group();
  body.position.y = 0.8;
  body.add(box(0.52, 0.64, 0.3, coat, 0, 0.32, 0));
  body.add(box(0.56, 0.12, 0.34, scarf, 0, 0.6, 0)); // atkı
  // atkının ucu: uçarken arkaya dalgalanır (dönme noktası boyunda)
  const tail = new THREE.Group();
  tail.position.set(0.12, 0.58, -0.19);
  tail.add(box(0.12, 0.3, 0.06, scarf, 0, -0.15, 0));
  body.add(tail);
  if (kind === 'kiz') {
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.36, 0.3, 8), coat);
    skirt.position.y = -0.04;
    skirt.castShadow = true;
    body.add(skirt);
  } else {
    body.add(box(0.53, 0.06, 0.31, dark, 0, 0.02, 0)); // kemer
    body.add(box(0.04, 0.5, 0.02, dark, 0, 0.32, -0.16)); // fermuar
  }
  // kollar (omuz 1.36)
  const armL = limb(0.16, 0.6, 0.18, coat), armR = limb(0.16, 0.6, 0.18, coat);
  for (const [a, sx] of [[armL, -1], [armR, 1]] as const) {
    a.add(box(0.17, 0.12, 0.19, skin, 0, -0.62, 0)); // el
    a.position.set(sx * 0.35, 1.38, 0);
  }
  // baş (boyun 1.44)
  const head = new THREE.Group();
  head.position.y = 1.44;
  head.add(box(0.42, 0.42, 0.42, skin, 0, 0.21, 0));
  head.add(box(0.07, 0.07, 0.02, dark, -0.09, 0.24, -0.215)); // gözler
  head.add(box(0.07, 0.07, 0.02, dark, 0.09, 0.24, -0.215));
  head.add(box(0.1, 0.03, 0.02, m('#b5655a'), 0, 0.1, -0.215)); // ağız
  head.add(box(0.44, 0.12, 0.44, hair, 0, 0.38, 0.01)); // saç üstü
  head.add(box(0.46, 0.13, 0.46, hat, 0, 0.47, 0)); // bere
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), hat);
  pom.position.y = 0.6;
  head.add(pom);
  if (kind === 'kiz') {
    head.add(box(0.44, 0.48, 0.1, hair, 0, 0.12, 0.2)); // arkada uzun saç
    head.add(box(0.06, 0.36, 0.3, hair, -0.22, 0.18, 0.05));
    head.add(box(0.06, 0.36, 0.3, hair, 0.22, 0.18, 0.05));
    head.add(box(0.05, 0.05, 0.02, m('#e58a9a'), -0.14, 0.15, -0.215)); // yanaklar
    head.add(box(0.05, 0.05, 0.02, m('#e58a9a'), 0.14, 0.15, -0.215));
  } else {
    head.add(box(0.44, 0.14, 0.06, hair, 0, 0.34, 0.2));
  }
  // bütün beden kalçadan eğilebilsin (uçarken öne yatar)
  const pose = new THREE.Group();
  pose.position.y = 0.9;
  const inner = new THREE.Group();
  inner.position.y = -0.9;
  inner.add(legL, legR, body, armL, armR, head);
  pose.add(inner);
  g.add(pose);

  let phase = 0, swing = 0, t = 0, fly = 0, glide = 0;
  const damp = (cur: number, to: number, k: number, dt: number) => cur + (to - cur) * (1 - Math.exp(-k * dt));
  return {
    group: g,
    animate(dt, speed, flying) {
      t += dt;
      const run = Math.min(1, speed / 4.3);
      phase += dt * (4 + speed * 1.6);
      fly = damp(fly, flying ? 1 : 0, 6, dt);
      // süzülme: uçarken hızlandıkça öne yatma (0 = havada durma, 1 = tam hız)
      glide = damp(glide, flying ? Math.min(1, speed / 7) : 0, 4, dt);
      swing = damp(swing, flying ? 0 : run, 8, dt);
      const s = Math.sin(phase) * 0.75 * swing;
      const hover = 1 - glide;
      // yürüme pozu
      let lx = s, rx = -s, ax = -s * 0.9, bx = s * 0.9, az = -0.05, bz = 0.05;
      // uçma pozu: havada dururken kollar yana açık ve yavaşça kanat çırpar, bacaklar sallanır;
      // hızlanınca beden öne yatar, kollar geriye süpürülür, bacaklar arkada hafifçe çırpar
      const flap = Math.sin(t * 3.2);
      const kick = Math.sin(t * 7) * 0.12;
      const fLx = hover * (Math.sin(t * 2.4) * 0.22 - 0.05) + glide * (-0.12 + kick);
      const fRx = hover * (-Math.sin(t * 2.4) * 0.22 - 0.05) + glide * (-0.12 - kick);
      const fAx = hover * (flap * 0.15) + glide * -0.35;
      const fAz = hover * (-1.0 - flap * 0.22) + glide * -0.28;
      lx += (fLx - lx) * fly; rx += (fRx - rx) * fly;
      ax += (fAx - ax) * fly; bx += (fAx - bx) * fly;
      az += (fAz - az) * fly; bz += (-fAz - bz) * fly;
      legL.rotation.x = lx; legR.rotation.x = rx;
      legL.rotation.z = -0.06 * fly * hover; legR.rotation.z = 0.06 * fly * hover;
      armL.rotation.set(ax, 0, az);
      armR.rotation.set(bx, 0, bz);
      pose.rotation.x = -1.05 * glide * fly;
      pose.rotation.z = Math.sin(t * 1.3) * 0.05 * fly * glide;
      body.rotation.x = run * 0.08 * (1 - fly);
      head.rotation.x = 0.75 * glide * fly; // öne yatınca baş ileri baksın
      tail.rotation.x = -(0.15 + glide * 1.1) * fly + Math.sin(t * 13) * 0.18 * glide * fly;
      tail.rotation.z = Math.sin(t * 9) * 0.1 * fly;
      const bob = Math.sin(t * 2.2) * 0.07 * fly * hover;
      body.position.y = 0.8 + Math.abs(Math.sin(phase)) * 0.04 * swing + Math.sin(t * 2) * 0.006;
      head.position.y = body.position.y + 0.64;
      pose.position.y = 0.9 + bob;
    },
  };
}
