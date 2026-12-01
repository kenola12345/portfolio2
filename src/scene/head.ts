import * as THREE from 'three';

/**
 * 主人公も敵も、ブロックの人形（ロブロックスやマインクラフトふう）：元のモデルの体は隠して、骨の位置に、四角い箱を置く。
 *   胴・腕（上腕・前腕・手）・脚（もも・すね・足）・頭の立方体。骨は動きのデータで動くので、技は、そのまま踊れる。
 * 主人公の頭の前面には、本人の顔写真（public/face.png、切り抜き）を貼る。敵は、色つきの頭に、かんたんな顔。
 */
export const STICK = { line: '#f1ece3' };

/** キャラの見た目（マインクラフトのスキンのように、部位ごとにドット絵で塗る） */
export interface Look {
  skin: string;
  hair: string;
  shirt: string;
  pants: string;
  shoes: string;
}

// ---- ドット絵のテクスチャ：小さなキャンバスを 1 ピクセルずつ塗って、補間なし（Nearest）で貼る ----
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const jitter = (hex: string, amt: number, r: () => number) => {
  const c = new THREE.Color(hex);
  const k = 1 + (r() - 0.5) * 2 * amt;
  return '#' + c.multiplyScalar(k).getHexString();
};
type Painter = (g: CanvasRenderingContext2D, w: number, h: number, r: () => number) => void;
function pixelTexture(w: number, h: number, seed: number, paint: Painter) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  paint(g, w, h, rng(seed));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  return { tex, g, c };
}
/** 1 色 + ドットごとの、ほんの少しの明るさのばらつき（マインクラフトの布・肌のざらつき） */
const noise = (color: string, amt = 0.07): Painter => (g, w, h, r) => {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    g.fillStyle = jitter(color, amt, r);
    g.fillRect(x, y, 1, 1);
  }
};
const dot = (g: CanvasRenderingContext2D, x: number, y: number, color: string, w = 1, h = 1) => {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
};

export function attachStick(model: THREE.Object3D, root: THREE.Object3D, drawnFace: boolean, look: Look): () => void {
  const bone = (n: string) => model.getObjectByName(n) as THREE.Object3D;
  const B = {
    pelvis: bone('bone_66'), neck: bone('bone_22'), head: bone('bone_11'),
    shA: bone('bone_101'), shB: bone('bone_201'),
    armA: [bone('bone_102'), bone('bone_104'), bone('bone_106')],
    armB: [bone('bone_202'), bone('bone_204'), bone('bone_206')],
    legA: [bone('bone_301'), bone('bone_302'), bone('bone_303'), bone('bone_304')],
    legB: [bone('bone_401'), bone('bone_402'), bone('bone_403'), bone('bone_404')],
  };
  if (Object.values(B).flat().some((b) => !b)) return () => {};

  const owned: { dispose: () => void }[] = [];
  const own = <T extends { dispose: () => void }>(o: T) => (owned.push(o), o);
  const box = own(new THREE.BoxGeometry(1, 1, 1));
  const mat = (tex: THREE.Texture) =>
    own(new THREE.MeshStandardMaterial({ map: own(tex), emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0.3, roughness: 0.95 }));
  const T = (w: number, h: number, seed: number, paint: Painter) => pixelTexture(w, h, seed, paint);

  // ---- 部位ごとの絵 ----
  const skinT = () => mat(T(8, 8, 1, noise(look.skin)).tex);
  const shirtPlain = () => mat(T(8, 8, 2, noise(look.shirt, 0.09)).tex);
  const pantsPlain = () => mat(T(8, 8, 3, noise(look.pants, 0.09)).tex);
  // 胴：前の面は、えりぐり（首の肌）つき。ほかの面は、無地の布
  const torsoFront = mat(
    T(8, 12, 5, (g, w, h, r) => {
      noise(look.shirt, 0.09)(g, w, h, r);
      for (let x = 2; x < 6; x++) dot(g, x, 0, jitter(look.skin, 0.05, r));
      for (let x = 3; x < 5; x++) dot(g, x, 1, jitter(look.skin, 0.05, r));
      for (let x = 0; x < w; x++) dot(g, x, h - 1, jitter(look.shirt, 0.04, r)); // すそ
    }).tex,
  );
  const torsoSide = shirtPlain();
  // 胴の箱は、頭と前後の向きが逆（place の向きの決め方のため）。前の絵は、−z の面に貼る
  const torsoMats = [torsoSide, torsoSide, torsoSide, torsoSide, torsoSide, torsoFront];
  // 腕：上腕 = 半そでの布、前腕・手 = 肌。上腕のすそは、布のふち
  const sleeve = mat(
    T(8, 8, 6, (g, w, h, r) => {
      noise(look.shirt, 0.09)(g, w, h, r);
      for (let x = 0; x < w; x++) dot(g, x, h - 1, jitter(look.shirt, 0.04, r));
    }).tex,
  );
  const forearm = skinT();
  const hand = skinT();
  // 脚：もも・すね = ズボン、足 = くつ（すそ・くつ底のふちつき）
  const thigh = pantsPlain();
  const shin = mat(
    T(8, 8, 7, (g, w, h, r) => {
      noise(look.pants, 0.09)(g, w, h, r);
      for (let x = 0; x < w; x++) dot(g, x, h - 1, jitter(look.pants, 0.04, r));
    }).tex,
  );
  const shoe = mat(
    T(8, 8, 8, (g, w, h, r) => {
      noise(look.shoes, 0.08)(g, w, h, r);
      for (let x = 0; x < w; x++) dot(g, x, h - 1, jitter('#2a2a2a', 0.1, r)); // 底
    }).tex,
  );

  const stick = new THREE.Group();
  stick.matrixAutoUpdate = false;
  root.add(stick);
  const part = (m: THREE.Material | THREE.Material[]) => {
    const mesh = new THREE.Mesh(box, m);
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = false;
    stick.add(mesh);
    return mesh;
  };
  const torso = part(torsoMats);
  const arms = [part(sleeve), part(forearm), part(sleeve), part(forearm)];
  const hands = [part(hand), part(hand)];
  const legs = [part(thigh), part(shin), part(thigh), part(shin)];
  const feet = [part(shoe), part(shoe)];

  // ---- 頭：16×16 のドット絵。上・後ろ = 髪、横 = 上は髪・下は肌、前 = 顔 ----
  const hairTex = () => mat(T(16, 16, 11, noise(look.hair, 0.12)).tex);
  const hairBack = hairTex();
  const hairTop = hairTex();
  const skinBottom = mat(T(16, 16, 12, noise(look.skin)).tex);
  // 主人公の顔：写真を縮めるのではなく、写真から読み取った特徴を、1 ドットずつ描いたドット絵（16×16）
  //   まん中分けのカーテンバング（眉のあたりまで）・細い目・小さな鼻・ゆるく笑う口・ほおのうすい赤み・片耳のピアス
  const C: Record<string, string> = {
    H: look.hair, h: '#352b25', S: look.skin, s: '#c99a78', e: '#1a120f', l: '#c9987a', b: '#2a1f19',
    n: '#cf9a76', c: '#e8a58f', m: '#a2584c', E: '#e6e6e6', w: '#f3e9de',
  };
  const heroFront = [
    'HHHHHHHHHHHHHHHH',
    'HHhHHHHHHHHHhHHH',
    'HHHHHHHHHHHHHHHH',
    'HHHHHHHHHHHHHHHH',
    'HHHHHHHSSHHHHHHH',
    'HHHHHHSSSSHHHHHH',
    'HHHHHbSSSSbHHHHH',
    'HHHHllSSSSllHHHH',
    'HHHSeeSSSSeeSHHH',
    'HHSSSSSSSSSSSSHH',
    'SSScSSSnnSSScSSS',
    'SSSSSSSSSSSSSSSS',
    'sSSSSSmmmmSSSSSs',
    'sSSSSSSSSSSSSSSs',
    'ssSSSSSSSSSSSSss',
    'sssSSSSSSSSSSsss',
  ];
  const fromGrid = (rows: string[], seed: number) =>
    T(16, 16, seed, (g, _w, _h, r) => {
      rows.forEach((row, y) => [...row].forEach((ch, x) => dot(g, x, y, ch === 'e' || ch === 'm' || ch === 'E' || ch === 'w' ? C[ch] : jitter(C[ch] ?? look.skin, 0.05, r))));
    });
  // 横：上は髪、下は肌。耳（少し濃い肌）つき。ピアスは、本人の右耳（モデルの −x の面）
  const sideRows = (earring: boolean) => {
    const rows: string[] = [];
    for (let y = 0; y < 16; y++) {
      let row = '';
      for (let x = 0; x < 16; x++) {
        let ch = y < 9 ? (y === 1 && x % 5 === 2 ? 'h' : 'H') : 'S';
        if (y >= 9 && y <= 12 && x >= 6 && x <= 9) ch = 's';
        if (earring && y === 13 && x >= 7 && x <= 8) ch = 'E';
        if (y >= 13 && x < 2 + (y - 13)) ch = ch;
        row += ch;
      }
      rows.push(row);
    }
    return rows;
  };
  const side = (earring: boolean) => mat(fromGrid(sideRows(earring), earring ? 21 : 22).tex);
  // 敵の顔：かんたんな絵
  const simpleFront = T(16, 16, 14, (g, w, h, r) => {
    noise(look.skin)(g, w, h, r);
    for (let y = 0; y < 4; y++) for (let x = 0; x < w; x++) dot(g, x, y, jitter(look.hair, 0.12, r));
    dot(g, 0, 4, look.hair, 2, 3);
    dot(g, 14, 4, look.hair, 2, 3);
    dot(g, 3, 7, '#ffffff', 3, 2);
    dot(g, 10, 7, '#ffffff', 3, 2);
    dot(g, 4, 7, '#2a1c14', 2, 2);
    dot(g, 11, 7, '#2a1c14', 2, 2);
    dot(g, 5, 11, '#7a3f35', 6, 1);
    dot(g, 7, 9, jitter(look.skin, 0.2, r), 2, 1);
  });
  const frontTex = drawnFace ? fromGrid(heroFront, 20).tex : simpleFront.tex;
  // 横が、敵では、ふつうの肌と髪
  const plainSide = () =>
    mat(
      T(16, 16, 13, (g, w, h, r) => {
        noise(look.skin)(g, w, h, r);
        for (let y = 0; y < 8; y++) for (let x = 0; x < w; x++) dot(g, x, y, jitter(look.hair, 0.12, r));
      }).tex,
    );
  const headMats = [drawnFace ? side(false) : plainSide(), drawnFace ? side(true) : plainSide(), hairTop, skinBottom, mat(frontTex), hairBack];
  const headMesh = new THREE.Mesh(box, headMats);
  headMesh.scale.set(0.26, 0.28, 0.26);
  headMesh.position.set(0, 1.78, 0.0); // 小さくした分、下げて、首につなぐ
  model.updateMatrixWorld(true);
  headMesh.updateMatrix();
  headMesh.applyMatrix4(model.matrixWorld);
  B.head.attach(headMesh);

  const P = (o: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
  const up = new THREE.Vector3(), side3 = new THREE.Vector3(), front = new THREE.Vector3();
  const x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3(), c = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  const scl = new THREE.Matrix4();
  /** a → b を y 軸にして、参照の向き ref から、箱の向きを決める。太さは w（横）と d（奥） */
  const place = (mesh: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, ref: THREE.Vector3, w: number, d: number, extra = 0) => {
    y.subVectors(b, a);
    const len = y.length();
    if (len < 1e-5) return;
    y.divideScalar(len);
    x.crossVectors(ref, y);
    if (x.lengthSq() < 1e-6) x.crossVectors(side3, y);
    x.normalize();
    z.crossVectors(x, y).normalize();
    c.addVectors(a, b).multiplyScalar(0.5);
    basis.makeBasis(x, y, z).setPosition(c);
    mesh.matrixWorld.multiplyMatrices(basis, scl.makeScale(w, len + extra, d));
  };

  const update = () => {
    const pel = P(B.pelvis), nk = P(B.neck);
    up.subVectors(nk, pel).normalize();
    side3.subVectors(P(B.shB), P(B.shA)).normalize();
    front.crossVectors(side3, up).normalize();
    side3.crossVectors(up, front).normalize();
    place(torso, pel, nk.clone().addScaledVector(up, 0.04), front, 0.5, 0.28);
    [B.armA, B.armB].forEach((ch, k) => {
      const [s0, e, w] = ch.map(P);
      place(arms[k * 2], s0, e, front, 0.16, 0.16, 0.02);
      place(arms[k * 2 + 1], e, w, front, 0.145, 0.145, 0.02);
      const dir = new THREE.Vector3().subVectors(w, e).normalize();
      place(hands[k], w, w.clone().addScaledVector(dir, 0.1), front, 0.145, 0.145);
    });
    [B.legA, B.legB].forEach((ch, k) => {
      const [h, kn, an, toe] = ch.map(P);
      place(legs[k * 2], h, kn, front, 0.2, 0.2, 0.02);
      place(legs[k * 2 + 1], kn, an, front, 0.17, 0.17, 0.02);
      place(feet[k], an.clone().addScaledVector(up, -0.02), toe, side3, 0.17, 0.12, 0.05);
    });
  };
  // 胴を最初に描く（renderOrder が小さい）ので、そこで、全部の箱の位置を更新すれば、ほかの箱は、新しい位置で描かれる
  torso.renderOrder = -1000;
  torso.onBeforeRender = update;

  return () => {
    stick.removeFromParent();
    headMesh.removeFromParent();
    owned.forEach((o) => o.dispose());
  };
}
