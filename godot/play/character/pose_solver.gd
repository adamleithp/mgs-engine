class_name PoseSolver
extends RefCounted

const TURNOUT := 0.12
const FURTHEST_STEP := 0.4
const THIGHS: Array[Rig.Bone] = [Rig.Bone.THIGH_L, Rig.Bone.THIGH_R]
const UPPER_ARMS: Array[Rig.Bone] = [Rig.Bone.UPPER_ARM_L, Rig.Bone.UPPER_ARM_R]

var bones: Array[Transform3D] = []

var _stance := PoseKeys.new()
var _mix := PoseKeys.new()
var _legs: Array[LimbBend] = [LimbBend.new(Rig.Bone.THIGH_L, Vector3.BACK), LimbBend.new(Rig.Bone.THIGH_R, Vector3.BACK)]
var _arms: Array[LimbBend] = [LimbBend.new(Rig.Bone.UPPER_ARM_L, Vector3.FORWARD), LimbBend.new(Rig.Bone.UPPER_ARM_R, Vector3.FORWARD)]
var _foot_lift := Vector2.ZERO
var _pelvis_drop := 0.0


func _init() -> void:
	bones.resize(Rig.Bone.COUNT)


func blend(i: PoseInput) -> void:
	var lying := smoothstep(1.0, 2.0, i.lowness)
	var crouched := smoothstep(0.0, 1.0, i.lowness) * (1.0 - lying)
	var standing := 1.0 - crouched - lying
	_mix.clear()
	_add(Stances.stand, i, standing * (1.0 - i.cover))
	_add(Stances.crouch, i, crouched * (1.0 - i.cover))
	_add(Stances.prone, i, lying)
	_add(Stances.wall_stand, i, standing * i.cover)
	_add(Stances.wall_crouch, i, crouched * i.cover)


func foot(n: int) -> Vector3:
	return _mix.feet[n].target


func finish(i: PoseInput, dt: float) -> void:
	var lying := smoothstep(1.0, 2.0, i.lowness)
	if i.lowness > 1.0:
		_mix.pelvis.y += sin(PI * minf(1.0, i.lowness - 1.0)) * 0.07
	_mix.pelvis.y -= i.landing * 0.26
	_mix.chest += i.landing * 0.35
	_ground_feet(i, 0.0 if i.traversing else (1.0 - lying) * (1.0 - i.air), dt)
	if i.air > 0.0:
		Actions.airborne(_mix, i.air)
	Actions.pick_up(_mix, i)
	if i.diving:
		Actions.dive(_mix, i)
	if i.traversing:
		Actions.traverse(_mix, i)
	var armed := maxf(i.aim, Actions.follow_through(i.since_throw))
	_mix.chest = lerpf(_mix.chest, _mix.chest * 0.55, armed)
	_mix.head = lerpf(_mix.head, 0.05, armed * lying)
	_place_trunk(i, lying)
	_place_limbs(i)


func _add(stance: Callable, i: PoseInput, weight: float) -> void:
	if weight <= 0.0:
		return
	stance.call(_stance, i)
	_mix.add(_stance, weight)


func _ground_feet(i: PoseInput, weight: float, dt: float) -> void:
	var rises := Vector2(i.left_floor, i.right_floor).clampf(-FURTHEST_STEP, FURTHEST_STEP) * weight
	_foot_lift = _foot_lift.lerp(rises, 1.0 - exp(-18.0 * dt))
	for n in 2:
		_mix.feet[n].target.y += _foot_lift[n]
	var lowest := minf(0.0, minf(_foot_lift.x, _foot_lift.y))
	_pelvis_drop = Flat.damp(_pelvis_drop, lowest * 0.85, 12.0, dt)
	_mix.pelvis.y += _pelvis_drop


func _place_trunk(i: PoseInput, lying: float) -> void:
	var upright := 1.0 - lying
	var lean := i.lean * upright
	var sway := _mix.sway
	_turn(Rig.Bone.HIPS, _mix.hips, sway * 0.55 * upright, lean * 0.5 + sway * 0.5 * lying)
	_turn(Rig.Bone.SPINE, lerpf(_mix.hips, _mix.chest, 0.5), 0.0, lean)
	_turn(Rig.Bone.CHEST, _mix.chest, -sway * upright + Actions.throw_twist(i) * lerpf(1.0, 0.45, lying), lean - sway * 0.35 * lying)
	var look := clampf(i.look_yaw, -1.25, 1.25)
	var nod := _mix.head + clampf(i.look_pitch, -0.6, 0.5)
	_turn(Rig.Bone.NECK, lerpf(_mix.chest, nod, 0.55), look * 0.45, 0.0)
	_turn(Rig.Bone.HEAD, nod, look, i.lean * 0.3)
	bones[Rig.Bone.HIPS].origin = _mix.pelvis
	_carry(Rig.Bone.SPINE, Rig.Bone.HIPS)
	_carry(Rig.Bone.CHEST, Rig.Bone.SPINE)
	_carry(Rig.Bone.NECK, Rig.Bone.CHEST)
	_carry(Rig.Bone.HEAD, Rig.Bone.NECK)


func _place_limbs(i: PoseInput) -> void:
	Actions.shade_eyes(_mix, i.peer, bones[Rig.Bone.HEAD].origin)
	for n in 2:
		var thigh := THIGHS[n]
		_carry(thigh, Rig.Bone.HIPS)
		_legs[n].reach(bones, _mix.feet[n])
		_turn(_legs[n].end, _mix.feet[n].pitch, PoseKeys.SIDES[n] * TURNOUT, 0.0)
		var arm := UPPER_ARMS[n]
		_carry(arm, Rig.Bone.CHEST)
		Actions.throw_arm(_mix, i, n, bones[arm].origin)
		_arms[n].reach(bones, _mix.hands[n])
		bones[_arms[n].end].basis = bones[_arms[n].lower].basis


func _turn(bone: Rig.Bone, pitch: float, yaw: float, roll: float) -> void:
	bones[bone].basis = Basis.from_euler(Vector3(pitch, yaw, roll), EULER_ORDER_YXZ)


func _carry(bone: Rig.Bone, parent: Rig.Bone) -> void:
	bones[bone].origin = bones[parent] * (Rig.FROM[bone] - Rig.FROM[parent])
