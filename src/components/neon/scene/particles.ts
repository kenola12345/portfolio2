import * as THREE from 'three';

/**
 * ふわふわ漂う紙吹雪（小さな三角）。Floor Kids のピンクの三角のように、会場の中を漂う。
 * 1 つの Points（BufferGeometry）にまとめ、位置は CPU で更新する。
 * カーソルの近くの紙吹雪は、画面上で外へ押し出され、離れるとバネで元の位置へゆっくり戻る。
 */
export function createParticles(count: number) {
  const base = new Float32Array(count * 3);
  const pos = new Float32Array(count * 3);
  const vel = new Float32Array(count * 3);
  const color = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const seed = new Float32Array(count);

  const palette = ['#ff5c93', '#5b8def', '#f2b134', '#3fb8af', '#fff6e8'].map((c) => new THREE.Color(c));
  for (let i = 0; i < count; i++) {
    const x = (Math.random() - 0.5) * 26;
    const y = 0.4 + Math.random() * 9;
    const z = -3 + Math.random() * 12;
    base.set([x, y, z], i * 3);
    pos.set([x, y, z], i * 3);
    const c = palette[Math.floor(Math.random() * palette.length)];
    color.set([c.r, c.g, c.b], i * 3);
    size[i] = 0.7 + Math.random() * 1.1;
    seed[i] = Math.random() * 100;
  }

  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(pos, 3);
  position.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', position);
  geometry.setAttribute('aColor', new THREE.BufferAttribute(color, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uPixel: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aSeed;
      uniform float uTime;
      uniform float uPixel;
      varying vec3 vColor;
      varying float vSpin;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.3 + aSeed) * 0.22;
        p.y += sin(uTime * 0.4 + aSeed * 1.7) * 0.2;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aSize * uPixel * (110.0 / -mv.z);
        vColor = aColor;
        vSpin = uTime * (0.6 + fract(aSeed) ) + aSeed;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vSpin;
      void main() {
        // 点の中に、くるくる回る三角を描く
        vec2 p = gl_PointCoord - 0.5;
        float c = cos(vSpin);
        float s = sin(vSpin);
        p = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
        // 正三角形（上向き）の内側か
        float d = max(abs(p.x) * 0.866 + p.y * 0.5, -p.y) - 0.22;
        if (d > 0.0) discard;
        gl_FragColor = vec4(vColor, 1.0);
      }
    `,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;

  const view = new THREE.Matrix4();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();

  /** mouse は画面上の位置（-1〜1）。カメラの向きに合わせて、紙吹雪を画面の外向きに押す */
  function update(camera: THREE.PerspectiveCamera, mouse: THREE.Vector2, active: boolean, dt: number) {
    const e = camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse).elements;
    view.fromArray(e);
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    up.setFromMatrixColumn(camera.matrixWorld, 1);
    const aspect = camera.aspect;
    const tanHalf = Math.tan((camera.fov * Math.PI) / 360);
    const radius = 0.34;
    const mx = mouse.x * aspect;
    const my = mouse.y;
    const k = Math.min(dt * 60, 2);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const px = pos[i3];
      const py = pos[i3 + 1];
      const pz = pos[i3 + 2];
      if (active) {
        const cw = e[3] * px + e[7] * py + e[11] * pz + e[15];
        if (cw > 0.1) {
          const nx = ((e[0] * px + e[4] * py + e[8] * pz + e[12]) / cw) * aspect;
          const ny = (e[1] * px + e[5] * py + e[9] * pz + e[13]) / cw;
          const dx = nx - mx;
          const dy = ny - my;
          const d = Math.hypot(dx, dy);
          if (d < radius && d > 0.0001) {
            const f = (1 - d / radius) ** 2 * cw * tanHalf * 0.09 * k;
            const ux = dx / d;
            const uy = dy / d;
            vel[i3] += (right.x * ux + up.x * uy) * f;
            vel[i3 + 1] += (right.y * ux + up.y * uy) * f;
            vel[i3 + 2] += (right.z * ux + up.z * uy) * f;
          }
        }
      }
      vel[i3] += (base[i3] - px) * 0.012 * k;
      vel[i3 + 1] += (base[i3 + 1] - py) * 0.012 * k;
      vel[i3 + 2] += (base[i3 + 2] - pz) * 0.012 * k;
      const damp = Math.pow(0.9, k);
      vel[i3] *= damp;
      vel[i3 + 1] *= damp;
      vel[i3 + 2] *= damp;
      pos[i3] = px + vel[i3] * k;
      pos[i3 + 1] = py + vel[i3 + 1] * k;
      pos[i3 + 2] = pz + vel[i3 + 2] * k;
    }
    position.needsUpdate = true;
  }

  return { points, material, update };
}
