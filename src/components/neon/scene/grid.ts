import * as THREE from 'three';

/**
 * 奥へどこまでも続く、光るグリッドの床。線の描画と、遠くへ消えていく透明度、中心から広がる光の波は、すべてシェーダーで計算する。
 */
export function createGrid() {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uBlue: { value: new THREE.Color('#2f6bff') },
      uViolet: { value: new THREE.Color('#8b5cf6') },
      uCyan: { value: new THREE.Color('#22d3ee') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorld;
      uniform float uTime;
      uniform vec3 uBlue;
      uniform vec3 uViolet;
      uniform vec3 uCyan;

      float gridLine(vec2 p, float size, float width) {
        vec2 c = p / size;
        vec2 g = abs(fract(c - 0.5) - 0.5) / fwidth(c);
        return 1.0 - min(min(g.x, g.y) / width, 1.0);
      }

      void main() {
        vec2 p = vWorld.xz;
        float minor = gridLine(p, 1.0, 1.1);
        float major = gridLine(p, 5.0, 1.6);
        float dist = length(p - vec2(0.0, 0.0));
        float fade = exp(-dist * 0.034);

        // 中心から広がる光の波
        float wave = fract(uTime * 0.09);
        float ring = smoothstep(2.5, 0.0, abs(dist - wave * 70.0));
        float pulse = ring * (1.0 - wave);

        vec3 color = uBlue * minor * 0.55 + mix(uBlue, uViolet, 0.55) * major * 1.1;
        color += uCyan * (minor + major) * pulse * 1.6;

        // 足もとの光だまり
        float pool = exp(-dist * 0.55);
        color += uBlue * pool * 0.16;

        float alpha = clamp((minor * 0.55 + major * 0.9) * fade + pool * 0.2 + pulse * (minor + major) * 0.4, 0.0, 1.0);
        gl_FragColor = vec4(color * fade + uBlue * pool * 0.1, alpha);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(240, 240, 1, 1), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.frustumCulled = false;
  return { mesh, material };
}
