import * as THREE from 'three';

/**
 * #8 Clearcoat Metallic Flake Shader
 * Extends Three.js MeshPhysicalMaterial with view-dependent procedural aluminum
 * micro-flake glitter & subtle clearcoat iridescence via onBeforeCompile.
 * Injected in linear HDR space at opaque_fragment so sparkles feed into Bloom & ACES.
 */
export function createClearcoatFlakeMaterial(colorHex: string): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    metalness: 0.78,
    roughness: 0.19,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    iridescence: 0.28,
    iridescenceIOR: 1.45,
    envMapIntensity: 1.75,
  });

  const uSunDir = { value: new THREE.Vector3(0.45, 0.72, 0.52).normalize() };
  mat.userData.uSunDir = uSunDir;
  mat.customProgramCacheKey = () => 'clearcoat_flake_v2';

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFlakeSunDir = uSunDir;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vFlakeWorldPos;
         varying vec3 vFlakeWorldNormal;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
         vFlakeWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
         vFlakeWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform vec3 uFlakeSunDir;
         varying vec3 vFlakeWorldPos;
         varying vec3 vFlakeWorldNormal;
         float flakeHash(vec3 p) {
           p = fract(p * 0.3183099 + 0.1);
           p *= 17.0;
           return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
         }`,
      )
      .replace(
        '#include <opaque_fragment>',
        `// High-frequency metallic micro-flake clearcoat sparkle in linear HDR space
         vec3 viewDirF = normalize(cameraPosition - vFlakeWorldPos);
         vec3 cell = floor(vFlakeWorldPos * 165.0);
         float h1 = flakeHash(cell);
         float h2 = flakeHash(cell + 13.7);
         float h3 = flakeHash(cell + 29.3);
         vec3 flakeN = normalize(vFlakeWorldNormal + (vec3(h1, h2, h3) - 0.5) * 0.42);
         vec3 halfF = normalize(normalize(uFlakeSunDir) + viewDirF);
         float sparkle = pow(max(0.0, dot(flakeN, halfF)), 96.0) * step(0.62, h1);
         float fresnelF = pow(1.0 - max(0.0, dot(viewDirF, normalize(vFlakeWorldNormal))), 3.5);
         outgoingLight += mix(vec3(1.0), diffuseColor.rgb + 0.35, 0.45) * sparkle * 0.95;
         outgoingLight += vec3(0.65, 0.82, 1.0) * fresnelF * 0.08;
         #include <opaque_fragment>`,
      );
  };

  return mat;
}
