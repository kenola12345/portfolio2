import * as THREE from 'three';

/**
 * 古い 3D ゲーム（PS2 の世代）のような見た目にする、このサイトのオリジナルの仕上げ。
 * - 低い解像度で描いて、くっきり拡大する（ギザギザのドット）
 * - 頂点を粗い格子に吸い付ける（ポリゴンがぷるぷる揺れる）
 * - 色の段階を減らし、ならんだ点で補う（ディザ）
 */
export const ps2 = {
  /** 画面の 1 ドットが、実際の何ピクセルか */
  pixel: 3.5,
  res: { value: new THREE.Vector2(160, 90) },
};

export function installPs2Look() {
  THREE.Material.prototype.onBeforeCompile = function (shader) {
    shader.uniforms.uSnap = ps2.res;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      #ifndef PS2_NO_SNAP
      if (gl_Position.w > 0.0) {
        vec2 ndc = gl_Position.xy / gl_Position.w;
        ndc = floor(ndc * uSnap * 0.5 + 0.5) / (uSnap * 0.5);
        gl_Position.xy = ndc * gl_Position.w;
      }
      #endif`,
    );
    if (shader.vertexShader.includes('PS2_NO_SNAP')) {
      shader.vertexShader = 'uniform vec2 uSnap;\n' + shader.vertexShader;
    }
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `#include <dithering_fragment>
      {
        float b = mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y) * 2.0, 4.0) / 4.0 - 0.375;
        gl_FragColor.rgb = floor(gl_FragColor.rgb * 20.0 + 0.5 + b * 0.9) / 20.0;
      }`,
    );
  };
}

/** くっきりしたドットの質感にする（なめらかに補間しない） */
export function crisp(tex: THREE.Texture) {
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.anisotropy = 1;
  return tex;
}
