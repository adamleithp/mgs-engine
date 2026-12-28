class_name Character
extends Node3D

const BODY := preload("res://play/shaders/body.gdshader")
const FAR_FROM := 15.0
const ROLL_RADIUS := 0.2
const SUDDEN_DROP := 0.8
const SETTLES_IN := 0.36
const BOUNDS := AABB(Vector3(-1.7, -0.9, -1.7), Vector3.ONE * 3.4)
const GRIP := Vector3(-0.065, -0.079, 0.045)

var solver := PoseSolver.new()
var material := ShaderMaterial.new()

var _skeleton := Rig.skeleton()
var _input := PoseInput.new()
var _held: Node3D
var _awake := false
var _ground := 0.0
var _tilt := 0.0
var _bank := 0.0
var _facing_before := 0.0


static func guard() -> Character:
	return Character.new(preload("res://play/models/guard.res"), preload("res://play/models/guard_far.res"))


static func scout() -> Character:
	return Character.new(preload("res://play/models/scout.res"), preload("res://play/models/scout_far.res"))


func _init(near: Mesh, far: Mesh) -> void:
	material.shader = BODY
	_input.time = randf() * 10.0
	add_child(_skeleton)
	_add_body(near).visibility_range_end = FAR_FROM
	_add_body(far).visibility_range_begin = FAR_FROM


func show_pose(pose: RoundPose, dt: float) -> void:
	visible = pose.on_duty
	if visible:
		update(Posture.new().of_round(pose), null, absf(dt))


func update(posture: Posture, footing: Footing, dt: float) -> void:
	_follow_ground(posture, dt)
	_ease(posture, dt)
	solver.blend(_input)
	_feel_floor(posture, footing, dt)
	solver.finish(_input, dt)
	for bone in Rig.Bone.COUNT:
		_skeleton.set_bone_pose(bone, solver.bones[bone])
	if _held:
		_held.transform = solver.bones[Rig.Bone.HAND_R] * Transform3D(Basis.IDENTITY, GRIP)
	_place(posture)
	_awake = true


func rest() -> void:
	_awake = false


func hold(item: Node3D) -> void:
	if _held == item:
		return
	if _held:
		_held.hide()
	_held = item
	if item:
		item.show()


func glow_through(overlay: Material) -> void:
	for body: GeometryInstance3D in _skeleton.get_children():
		body.material_overlay = overlay


func set_known(known: bool) -> void:
	for body: GeometryInstance3D in _skeleton.get_children():
		body.set_instance_shader_parameter("known", 1.0 if known else 0.0)


func _add_body(mesh: Mesh) -> MeshInstance3D:
	var body := MeshInstance3D.new()
	body.mesh = mesh
	body.material_override = material
	body.custom_aabb = BOUNDS
	_skeleton.add_child(body)
	body.skeleton = NodePath("..")
	return body


func _follow_ground(posture: Posture, dt: float) -> void:
	var y := posture.position.y
	var leaves_ground := posture.airborne or posture.dive != null or posture.traverse != null
	var exact := not _awake or leaves_ground or absf(_ground - y) > SUDDEN_DROP
	_ground = y if exact else Flat.damp(_ground, y, 16.0, dt)


func _ease(posture: Posture, dt: float) -> void:
	var into_body := Basis(Vector3.UP, -posture.facing)
	var way := into_body * posture.velocity
	var speed := Flat.length(way)
	var steering := speed > 0.05 and not posture.reversing
	_input.travel = Vector2(way.x, way.z) / speed if steering else Vector2(0.0, 1.0)
	var turning := angle_difference(_facing_before, posture.facing) / dt if _awake and dt > 0.0 else 0.0
	_facing_before = posture.facing
	_input.time += dt
	_input.lowness = posture.lowness
	_input.gait = posture.gait
	_input.landing = posture.landing
	_input.since_throw = posture.since_throw
	_input.since_pickup = posture.since_pickup
	_input.speed = _toward(_input.speed, 0.0 if posture.traverse else speed, 14.0, dt)
	_input.lean = _toward(_input.lean, clampf(-turning * speed * 0.012, -0.24, 0.24), 8.0, dt)
	_input.air = _toward(_input.air, 1.0 if posture.airborne else 0.0, 10.0, dt)
	_input.cover = _toward(_input.cover, 1.0 if posture.against_wall else 0.0, 9.0, dt)
	_input.look_yaw = _toward(_input.look_yaw, posture.look_yaw, 8.0, dt)
	_input.look_pitch = _toward(_input.look_pitch, posture.look_pitch, 8.0, dt)
	_input.aim = _toward(_input.aim, 1.0 if posture.aiming else 0.0, 13.0, dt)
	_input.peer = _toward(_input.peer, 1.0 if posture.peering else 0.0, 9.0, dt)
	_read_dive(posture)
	_read_traverse(posture, into_body)


func _toward(from: float, to: float, rate: float, dt: float) -> float:
	return Flat.damp(from, to, rate, dt) if _awake else to


func _read_dive(posture: Posture) -> void:
	var dive := posture.dive
	_input.diving = dive != null
	if dive:
		_input.dive_time = maxf(0.0, dive.time - posture.behind)
		_input.since_landing = maxf(0.0, _input.dive_time - dive.landed_at) if dive.landed() else 0.0


func _read_traverse(posture: Posture, into_body: Basis) -> void:
	var traverse := posture.traverse
	_input.traversing = traverse != null
	if traverse:
		_input.climbing = traverse.kind == Traverse.Kind.CLIMB
		_input.traverse_progress = clampf((traverse.time - posture.behind) / traverse.duration, 0.0, 1.0)
		_input.lip = into_body * (traverse.lip - Vector3(posture.position.x, _ground, posture.position.z))


func _feel_floor(posture: Posture, footing: Footing, dt: float) -> void:
	var lying := 0.0 if posture.traverse else smoothstep(1.2, 2.0, posture.lowness)
	if _input.diving:
		lying *= smoothstep(0.0, SETTLES_IN, _input.since_landing)
	_input.left_floor = 0.0
	_input.right_floor = 0.0
	var slope := 0.0
	var bank := 0.0
	if footing:
		var root := Transform3D(Basis(Vector3.UP, posture.facing), Vector3(posture.position.x, _ground, posture.position.z))
		if posture.lowness < 2.0 and not _input.traversing:
			_input.left_floor = footing.rise(root.origin, root * solver.foot(0))
			_input.right_floor = footing.rise(root.origin, root * solver.foot(1))
		if lying > 0.0:
			var head := footing.rise(root.origin, root * Vector3(0.0, 0.0, 0.65))
			var heels := footing.rise(root.origin, root * Vector3(0.0, 0.0, -0.65))
			var left := footing.rise(root.origin, root * Vector3(0.3, 0.0, 0.0))
			var right := footing.rise(root.origin, root * Vector3(-0.3, 0.0, 0.0))
			slope = atan2(heels - head, 1.3) * lying
			bank = atan2(left - right, 0.6) * lying
	_tilt = _toward(_tilt, clampf(slope, -0.7, 0.7), 10.0, dt)
	_bank = _toward(_bank, clampf(bank, -0.5, 0.5), 10.0, dt)


func _place(posture: Posture) -> void:
	var turned := 0.0
	var roll := posture.roll
	if roll:
		var progress := clampf((roll.time - posture.behind) / PlayerTuning.ROLL_TIME, 0.0, 1.0)
		turned = smoothstep(0.0, 1.0, progress) * TAU * -roll.side
	var aside := sin(turned) * ROLL_RADIUS
	rotation = Vector3(_tilt, posture.facing, _bank + turned)
	position = Vector3(
		posture.position.x + aside * cos(posture.facing),
		_ground + (1.0 - cos(turned)) * ROLL_RADIUS,
		posture.position.z - aside * sin(posture.facing),
	)
