import * as THREE from 'three';
import { surfaceMaterial } from '../surfaceMaterial';

const paintedMetal = (tint: string, side?: THREE.Side) =>
  surfaceMaterial('metal', { size: 2.4, tint, roughness: 0.6, metalness: 0.25, bump: 0.5, side });

export const createMaterials = () => ({
  concrete: surfaceMaterial('concrete', { size: 3.2 }),
  darkConcrete: surfaceMaterial('concrete', { size: 2.2, tint: '#8f8c84' }),
  rock: surfaceMaterial('rock', { size: 2.6, bump: 2.2 }),
  stones: surfaceMaterial('rock', { size: 1.1, tint: '#d8d2c4', bump: 2 }),
  bark: surfaceMaterial('bark', { size: 1.2, tint: '#d6c4ae', bump: 2.2 }),
  deadwood: surfaceMaterial('bark', { size: 1.2, tint: '#e2d6c4', bump: 2.2, dissolve: true }),
  timber: surfaceMaterial('bark', { size: 1.6, tint: '#e6cfa8', bump: 1.4 }),
  hollow: surfaceMaterial('bark', { size: 1.9, tint: '#e0c39c', bump: 1.6 }),
  straw: surfaceMaterial('grass', { size: 0.8, tint: '#efdca6', bump: 1.6 }),
  canvas: surfaceMaterial('concrete', { size: 0.9, tint: '#c9ae7c' }),
  green: paintedMetal('#7f8a72'),
  ochre: paintedMetal('#c08a4a'),
  pale: paintedMetal('#c9ccc4'),
  dish: paintedMetal('#c9ccc4', THREE.DoubleSide),
  rust: surfaceMaterial('metal', { size: 1.2, tint: '#b0713f', roughness: 0.8, metalness: 0.2, bump: 0.7 }),
  steel: surfaceMaterial('metal', { size: 1.4, tint: '#7c8086', roughness: 0.5, metalness: 0.5, bump: 0.5 }),
  pole: surfaceMaterial('metal', { size: 1.4, tint: '#7c8086', roughness: 0.5, metalness: 0.5, bump: 0.5, dissolve: true }),
  black: new THREE.MeshStandardMaterial({ color: '#141617', roughness: 0.35, metalness: 0.2 }),
  rubber: new THREE.MeshStandardMaterial({ color: '#1b1a18', roughness: 0.9 }),
  cutWood: new THREE.MeshStandardMaterial({ color: '#b08a58', roughness: 0.95 }),
  lamp: new THREE.MeshStandardMaterial({ color: '#201208', emissive: '#ff5a2a', emissiveIntensity: 3 }),
  screen: new THREE.MeshStandardMaterial({ color: '#0a1512', emissive: '#7fe0c0', emissiveIntensity: 1.5 }),
});

export type MaterialName = keyof ReturnType<typeof createMaterials>;
