class_name PoseKeys
extends RefCounted

const SIDES: Array[float] = [1.0, -1.0]

var pelvis := Vector3.ZERO
var hips := 0.0
var chest := 0.0
var head := 0.0
var sway := 0.0
var feet: Array[Limb] = [Limb.new(), Limb.new()]
var hands: Array[Limb] = [Limb.new(), Limb.new()]


func clear() -> void:
	pelvis = Vector3.ZERO
	hips = 0.0
	chest = 0.0
	head = 0.0
	sway = 0.0
	for n in 2:
		feet[n].clear()
		hands[n].clear()


func add(other: PoseKeys, weight: float) -> void:
	pelvis += other.pelvis * weight
	hips += other.hips * weight
	chest += other.chest * weight
	head += other.head * weight
	sway += other.sway * weight
	for n in 2:
		feet[n].add(other.feet[n], weight)
		hands[n].add(other.hands[n], weight)


class Limb:
	var target := Vector3.ZERO
	var pole := Vector3.ZERO
	var pitch := 0.0

	func clear() -> void:
		target = Vector3.ZERO
		pole = Vector3.ZERO
		pitch = 0.0

	func add(other: Limb, weight: float) -> void:
		target += other.target * weight
		pole += other.pole * weight
		pitch += other.pitch * weight

	func lean_to(to_target: Vector3, to_pole: Vector3, weight: float) -> void:
		target = target.lerp(to_target, weight)
		pole = pole.lerp(to_pole, weight)
