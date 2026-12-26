import * as THREE from 'three';

/** Only soldiers the player has seen are put on this layer, and only the sense view draws it. */
export const SENSED = 1;

function yellowMatcap() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const f = g.createRadialGradient(56, 46, 4, 64, 64, 64);
  f.addColorStop(0, '#ffe45c');
  f.addColorStop(0.6, '#f7c600');
  f.addColorStop(0.86, '#c98f00');
  f.addColorStop(1, '#fff2a8');
  g.fillStyle = f;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** The world drained to black and white, with known soldiers glowing yellow through anything. */
export class SenseView {
  private readonly target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  private readonly highlight = new THREE.MeshMatcapMaterial({ matcap: yellowMatcap(), fog: false, toneMapped: false, transparent: true });
  private readonly screen = new THREE.Scene();
  private readonly flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly drain: THREE.ShaderMaterial;
  private readonly size = new THREE.Vector2();

  constructor() {
    this.drain = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { view: { value: this.target.texture }, amount: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `varying vec2 vUv; uniform sampler2D view; uniform float amount;
void main() {
  vec3 c = texture2D(view, vUv).rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float edge = length((vUv - 0.5) * vec2(1.25, 1.0));
  vec3 grey = vec3(l) * 0.72 * mix(1.0, 0.35, smoothstep(0.35, 0.85, edge));
  gl_FragColor = vec4(mix(c, grey, amount), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    });
    this.screen.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.drain));
  }

  /** `amount` 0 is the ordinary picture, 1 is fully sensing. */
  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, amount: number) {
    if (amount < 0.01) return renderer.render(scene, camera);
    renderer.getDrawingBufferSize(this.size);
    if (this.target.width !== this.size.x || this.target.height !== this.size.y) this.target.setSize(this.size.x, this.size.y);
    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    this.drain.uniforms.amount.value = amount;
    renderer.render(this.screen, this.flat);

    this.highlight.opacity = amount;
    const { autoUpdate } = renderer.shadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.autoClear = false;
    renderer.clearDepth();
    camera.layers.set(SENSED);
    scene.overrideMaterial = this.highlight;
    renderer.render(scene, camera);
    scene.overrideMaterial = null;
    camera.layers.set(0);
    renderer.autoClear = true;
    renderer.shadowMap.autoUpdate = autoUpdate;
  }
}
