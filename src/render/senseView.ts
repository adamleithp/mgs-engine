import * as THREE from 'three';
import { drawnTexture } from './textures/canvas';

export const SENSED = 1;

const yellowMatcap = () =>
  drawnTexture(128, (g) => {
    const f = g.createRadialGradient(56, 46, 4, 64, 64, 64);
    f.addColorStop(0, '#ffe45c');
    f.addColorStop(0.6, '#f7c600');
    f.addColorStop(0.86, '#c98f00');
    f.addColorStop(1, '#fff2a8');
    g.fillStyle = f;
    g.fillRect(0, 0, 128, 128);
  });

const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const FRAGMENT = `varying vec2 vUv; uniform sampler2D view; uniform float amount;
void main() {
  vec3 c = sRGBTransferEOTF(vec4(texture2D(view, vUv).rgb, 1.0)).rgb;
  float edge = length((vUv - 0.5) * vec2(1.25, 1.0));
  vec3 grey = vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))) * 0.72 * mix(1.0, 0.35, smoothstep(0.35, 0.85, edge));
  gl_FragColor = vec4(mix(c, grey, amount), 1.0);
  #include <colorspace_fragment>
}`;

export interface Highlightable {
  setLayer(layer: number, on: boolean): void;
}

export class SenseView {
  private readonly highlight = new THREE.MeshMatcapMaterial({ matcap: yellowMatcap(), fog: false, toneMapped: false, transparent: true });
  private readonly screen = new THREE.Scene();
  private readonly flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly drain = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: { view: { value: null }, amount: { value: 0 } },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
  });
  private readonly size = new THREE.Vector2();
  private picture = new THREE.FramebufferTexture(1, 1);

  constructor() {
    this.screen.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.drain));
  }

  rehearse(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, example: Highlightable) {
    example.setLayer(SENSED, true);
    this.render(renderer, scene, camera, 1);
    example.setLayer(SENSED, false);
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, amount: number) {
    renderer.render(scene, camera);
    if (amount < 0.01) return;
    this.drainColour(renderer, amount);
    this.drawHighlights(renderer, scene, camera, amount);
  }

  private drainColour(renderer: THREE.WebGLRenderer, amount: number) {
    renderer.getDrawingBufferSize(this.size);
    const { width, height } = this.picture.image;
    if (width !== this.size.x || height !== this.size.y) {
      this.picture.dispose();
      this.picture = new THREE.FramebufferTexture(this.size.x, this.size.y);
    }
    renderer.copyFramebufferToTexture(this.picture);
    this.drain.uniforms.view.value = this.picture;
    this.drain.uniforms.amount.value = amount;
    renderer.render(this.screen, this.flat);
  }

  private drawHighlights(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, amount: number) {
    this.highlight.opacity = amount;
    renderer.shadowMap.autoUpdate = false;
    renderer.autoClear = false;
    camera.layers.set(SENSED);
    scene.overrideMaterial = this.highlight;
    renderer.render(scene, camera);
    scene.overrideMaterial = null;
    camera.layers.set(0);
    renderer.autoClear = true;
    renderer.shadowMap.autoUpdate = true;
  }
}
