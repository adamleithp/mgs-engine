import * as THREE from 'three';

export function createSky(sun: THREE.Vector3, haze: THREE.Color) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { sun: { value: sun }, haze: { value: haze } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `
varying vec3 vDir;
uniform vec3 sun;
uniform vec3 haze;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.1 + 3.7; a *= 0.5; } return s; }
void main() {
  vec3 d = normalize(vDir);
  float up = max(d.y, 0.0);
  float glow = max(dot(d, sun), 0.0);
  vec3 col = mix(haze, vec3(0.30, 0.43, 0.50), smoothstep(0.02, 0.55, up));
  col += vec3(0.95, 0.62, 0.32) * pow(glow, 7.0) * 0.38;
  vec2 q = d.xz / (up + 0.16);
  float c = smoothstep(0.46, 0.85, fbm(q * vec2(0.55, 1.1) + 2.0)) * smoothstep(0.03, 0.24, up);
  col = mix(col, mix(vec3(0.72, 0.66, 0.62), vec3(1.15, 0.98, 0.78), pow(glow, 3.0) * 0.8 + 0.25), c * 0.75);
  col += vec3(6.0, 4.6, 3.0) * smoothstep(0.9993, 0.9997, glow);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), m);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}
