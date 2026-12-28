class_name LimbBend
extends RefCounted

const STRAIGHTEST := 0.9985
const TIGHTEST := 0.03

var upper: Rig.Bone
var lower: Rig.Bone
var end: Rig.Bone

var _upper_length: float
var _lower_length: float
var _upper_bind: Basis
var _lower_bind: Basis


func _init(from: Rig.Bone, bends_toward: Vector3) -> void:
	upper = from
	lower = (from + 1) as Rig.Bone
	end = (from + 2) as Rig.Bone
	_upper_length = Rig.FROM[upper].distance_to(Rig.TO[upper])
	_lower_length = Rig.FROM[lower].distance_to(Rig.TO[lower])
	var hinge := (Rig.TO[lower] - Rig.FROM[upper]).cross(bends_toward).normalized()
	_upper_bind = _bind(upper, hinge)
	_lower_bind = _bind(lower, hinge)


func reach(bones: Array[Transform3D], limb: PoseKeys.Limb) -> void:
	var start := bones[upper].origin
	var toward := limb.target - start
	var distance := clampf(toward.length(), absf(_upper_length - _lower_length) + TIGHTEST, (_upper_length + _lower_length) * STRAIGHTEST)
	toward = toward.normalized()
	var hinge := toward.cross(limb.pole)
	hinge = Vector3.LEFT if hinge.length_squared() < 1e-6 else hinge.normalized()
	var bend := hinge.cross(toward).normalized()
	var turn := clampf((_upper_length * _upper_length + distance * distance - _lower_length * _lower_length) / (2.0 * _upper_length * distance), -1.0, 1.0)
	var along := toward * turn + bend * sqrt(1.0 - turn * turn)
	var joint := start + along * _upper_length
	var tip := start + toward * distance
	bones[upper] = Transform3D(_basis(along, hinge) * _upper_bind, start)
	bones[lower] = Transform3D(_basis((tip - joint).normalized(), hinge) * _lower_bind, joint)
	bones[end].origin = tip


static func _basis(along: Vector3, hinge: Vector3) -> Basis:
	return Basis(along, hinge, along.cross(hinge))


static func _bind(bone: Rig.Bone, hinge: Vector3) -> Basis:
	var along := (Rig.TO[bone] - Rig.FROM[bone]).normalized()
	return _basis(along, (hinge - along * hinge.dot(along)).normalized()).transposed()
