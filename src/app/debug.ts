import * as THREE from 'three';
import { sightRange } from '../engine/guards/sight';
import { GUARD_TUNING } from '../engine/guards/tuning';
import type { Sim } from '../engine/sim';

const SEEING = '#ef5b3a';
const UNAWARE = '#f3ead6';

function sightCone() {
  const shape = new THREE.CircleGeometry(1, 24, -GUARD_TUNING.focus, GUARD_TUNING.focus * 2);
  return shape.rotateX(-Math.PI / 2).rotateY(-Math.PI / 2);
}

export class DebugView {
  private on = false;
  private readonly group = new THREE.Group();
  private readonly cones: readonly THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[];
  private readonly body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.3, 1, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: '#7fe0c0', wireframe: true }),
  );
  private readonly text: HTMLElement;

  constructor(scene: THREE.Scene, text: HTMLElement, guards: number) {
    const cone = sightCone();
    this.text = text;
    this.cones = Array.from(
      { length: guards },
      () => new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide })),
    );
    this.group.visible = false;
    this.group.add(this.body, ...this.cones);
    scene.add(this.group);
  }

  toggle() {
    this.on = !this.on;
    this.group.visible = this.on;
    this.text.hidden = !this.on;
  }

  update(sim: Sim, frameMs: number) {
    if (!this.on) return;
    const { player, guards } = sim;
    this.body.position.set(player.pos.x, player.pos.y + player.height / 2, player.pos.z);
    this.body.scale.y = player.height;
    guards.forEach((g, i) => {
      const cone = this.cones[i];
      cone.position.set(g.pos.x, g.pos.y + 0.5, g.pos.z);
      cone.rotation.y = g.heading;
      cone.scale.setScalar(sightRange(g, { hidden: sim.camouflage.hidden, lowness: player.lowness }));
      cone.material.color.set(g.seeing ? SEEING : UNAWARE);
    });
    this.text.textContent = this.report(sim, frameMs);
  }

  private report({ player: p, camouflage, guards }: Sim, frameMs: number) {
    return [
      `frame    ${frameMs.toFixed(1)} ms`,
      `mode     ${p.mode} / ${p.stance} (${p.lowness.toFixed(2)})`,
      `speed    ${p.speed.toFixed(2)} m/s`,
      `position ${p.pos.x.toFixed(1)}, ${p.pos.y.toFixed(1)}, ${p.pos.z.toFixed(1)}`,
      `surface  ${p.surface}`,
      ...Object.entries(camouflage.parts).map(([part, v]) => `${part.padEnd(9)}${v.toFixed(0)}`),
      `hidden   ${camouflage.hidden.toFixed(0)}%  seen from ${camouflage.seenFrom.toFixed(1)} m`,
      ...guards.map((g) => `guard ${g.id + 1}  ${g.state} ${(g.notice * 100).toFixed(0)}%`),
    ].join('\n');
  }
}
