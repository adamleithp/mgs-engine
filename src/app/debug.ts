import * as THREE from 'three';
import { sightDistance } from '../engine/concealment';
import { GUARD_TUNING } from '../engine/guard';
import type { Sim } from '../engine/sim';

/** Press ` in game: guard sight cones, body shape and live numbers, for tuning. */
export class DebugView {
  private on = false;
  private readonly group = new THREE.Group();
  private readonly cones: THREE.Mesh[] = [];
  private readonly body: THREE.Mesh;
  private readonly text: HTMLElement;

  constructor(scene: THREE.Scene, text: HTMLElement) {
    this.text = text;
    this.group.visible = false;
    this.body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.3, 1, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: '#7fe0c0', wireframe: true }),
    );
    this.group.add(this.body);
    scene.add(this.group);
  }

  toggle() {
    this.on = !this.on;
    this.group.visible = this.on;
    this.text.hidden = !this.on;
  }

  update(sim: Sim, frameMs: number) {
    if (!this.on) return;
    const p = sim.player;
    this.body.position.set(p.pos.x, p.pos.y + p.height / 2, p.pos.z);
    this.body.scale.y = p.height;
    const range = sightDistance(sim.hidden);
    sim.guards.forEach((g, i) => {
      let c = this.cones[i];
      if (!c) {
        const geo = new THREE.CircleGeometry(1, 24, -GUARD_TUNING.focus, GUARD_TUNING.focus * 2);
        geo.rotateX(-Math.PI / 2);
        geo.rotateY(-Math.PI / 2);
        c = this.cones[i] = new THREE.Mesh(
          geo,
          new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }),
        );
        this.group.add(c);
      }
      c.position.set(g.pos.x, g.pos.y + 0.5, g.pos.z);
      c.rotation.y = g.facing + g.look;
      c.scale.setScalar(range * (g.state === 'alert' ? GUARD_TUNING.alertSight : 1));
      (c.material as THREE.MeshBasicMaterial).color.set(g.seeing ? '#ef5b3a' : '#f3ead6');
    });
    this.text.textContent = [
      `frame    ${frameMs.toFixed(1)} ms`,
      `mode     ${p.mode} / ${p.stance} (${p.lowness.toFixed(2)})`,
      `speed    ${p.speed.toFixed(2)} m/s`,
      `position ${p.pos.x.toFixed(1)}, ${p.pos.y.toFixed(1)}, ${p.pos.z.toFixed(1)}`,
      `surface  ${p.surface}`,
      ...Object.entries(sim.concealment.parts).map(([k, v]) => `${k.padEnd(9)}${v.toFixed(0)}`),
      `hidden   ${sim.hidden.toFixed(0)}%  seen from ${range.toFixed(1)} m`,
      ...sim.guards.map((g) => `guard ${g.id + 1}  ${g.state} ${(g.notice * 100).toFixed(0)}%`),
    ].join('\n');
  }
}
