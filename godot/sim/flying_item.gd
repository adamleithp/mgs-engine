class_name FlyingItem
extends RefCounted

const GRAVITY := 9.81
const RADIUS := 0.06
const TOUCHING := 0.01

var kind: Items.Kind
var position: Vector3
var velocity: Vector3
var thrown_from: Vector3
var age := 0.0
var bounces := 0


func fly(physics: PhysicsWorld, dt: float) -> bool:
	velocity.y -= GRAVITY * dt
	var motion := velocity * dt
	var hit := physics.sweep_sphere(position, RADIUS, motion)
	position += motion * (maxf(0.0, physics.sweep_fraction - TOUCHING) if hit else 1.0)
	return hit
