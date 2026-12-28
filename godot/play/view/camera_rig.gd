class_name CameraRig
extends Camera3D

const RADIUS := 0.17
const GAP := 0.02
const OPEN_FOV := 58.0
const ZOOM_FOV := 34.0
const SPRINT_FOV := 6.0
const STARTLED_FOV := -7.0
const EYE := Vector3(1.5, 1.02, 0.52)
const BOOM := Vector3(2.9, 2.65, 2.75)
const AIM_BOOM := 2.1
const ZOOM_BOOM := 1.35
const SHOULDER := 0.46
const AIM_SHOULDER := 0.62
const ZOOM_SHOULDER := 0.5
const HIGHEST_PITCH := -0.75
const LOWEST_PITCH := 1.15
const EDGE_OUT := 1.15
const WIDEST_GLIDE := 0.6
const START_PITCH := 0.12

var yaw := 0.0
var pitch := START_PITCH
var shoulder := 1.0
var zooming := false
var aiming := false
var startled := false

var _side := 1.0
var _wall_side := 0.0
var _zoomed := 0.0
var _aimed := 0.0
var _startle := 0.0
var _shake := 0.0
var _lift := 0.0
var _settled := false

var _offset := Vector3(SHOULDER, 0.0, -BOOM.x)
var _nudge := Vector3.ZERO
var _pivot := Vector3.ZERO
var _centre := Vector3.ZERO
var _forward := Vector3.BACK
var _right := Vector3.LEFT
var _up := Vector3.UP
var _seat := Vector3.ZERO
var _at := Vector3.ZERO


func _init() -> void:
	fov = OPEN_FOV
	near = 0.08
	far = 900.0


func look(turn: Vector2) -> void:
	yaw -= turn.x
	pitch = clampf(pitch + turn.y, HIGHEST_PITCH, LOWEST_PITCH)


func bump(strength: float) -> void:
	_shake = maxf(_shake, strength)


func face(heading: float) -> void:
	yaw = heading
	pitch = START_PITCH
	_settled = false


func follow(player: Player, at: Vector3, dt: float) -> void:
	var cover := player.cover()
	var physics := player.physics
	_keep_up(at + Vector3.UP * Stance.by_lowness(player.lowness, EYE), dt)
	_orient()
	_clear_wall(cover, physics, dt)
	_choose_shoulder(cover, dt)
	var back := _boom_length(player, cover)
	_place_behind(back, physics)
	var pinned := _swing(physics, dt) < back * (0.98 if _lift > 0.5 else 0.6)
	_look_over_low_things(cover != null, pinned, back, physics, dt)
	_aim_lens(player.speed())
	_settled = true


func _keep_up(seat: Vector3, dt: float) -> void:
	_seat = seat
	if not _settled:
		_pivot = seat
	_pivot.x = Flat.damp(_pivot.x, seat.x, 22.0, dt)
	_pivot.z = Flat.damp(_pivot.z, seat.z, 22.0, dt)
	_pivot.y = Flat.damp(_pivot.y, seat.y, 11.0, dt)
	_zoomed = Flat.damp(_zoomed, 1.0 if zooming else 0.0, 10.0, dt)
	_aimed = Flat.damp(_aimed, 1.0 if aiming else 0.0, 9.0, dt)
	_startle = Flat.damp(_startle, 1.0 if startled else 0.0, 10.0, dt)
	_shake = Flat.damp(_shake, 0.0, 9.0, dt)


func _orient() -> void:
	var level := cos(pitch)
	_forward = Vector3(sin(yaw) * level, -sin(pitch), cos(yaw) * level)
	_right = Vector3(-cos(yaw), 0.0, sin(yaw))
	_up = _right.cross(_forward)


func _reach(physics: PhysicsWorld, from: Vector3, motion: Vector3) -> float:
	if motion.length_squared() < 1e-8 or not physics.sweep_sphere(from, RADIUS, motion, PhysicsWorld.STOPS_CAMERA):
		return 1.0
	return maxf(0.0, physics.sweep_fraction - GAP / motion.length())


func _clear_wall(cover: WallCover, physics: PhysicsWorld, dt: float) -> void:
	var target := Vector3.UP * _lift * 0.5
	var at_edge := cover != null and cover.edge != 0.0
	if cover:
		var off := (0.08 if cover.low else 0.32) * (0.5 if at_edge else 1.0)
		var rise := maxf(0.3, cover.top + 0.42 - _seat.y) if cover.low else 0.0
		target = cover.normal * off + cover.edge_direction() * EDGE_OUT * (0.55 if aiming else 1.0) + Vector3.UP * rise
	target *= _reach(physics, _seat, target)
	_nudge = _nudge.lerp(target, _ease(7.0 if at_edge else 9.0, dt))
	_centre = _pivot + _nudge


func _choose_shoulder(cover: WallCover, dt: float) -> void:
	_wall_side = _open_side(cover) if cover and not cover.low else 0.0
	var lean := shoulder
	if cover and cover.edge != 0.0:
		lean = signf(cover.edge_direction().dot(_right))
	elif _wall_side != 0.0:
		lean = _wall_side
	_side = lerpf(_side, lean, _ease(7.0, dt))


func _open_side(cover: WallCover) -> float:
	var open := cover.normal.dot(_right)
	return signf(open) if absf(open) > 0.25 else _wall_side


func _boom_length(player: Player, cover: WallCover) -> float:
	var rest := lerpf(Stance.by_lowness(player.lowness, BOOM) + _sprinting(player.speed()) * 0.55, AIM_BOOM, _aimed)
	var facing_out := 0.0
	if cover and not cover.low:
		facing_out = smoothstep(-0.35, 0.3, _forward.dot(cover.normal))
	return lerpf(rest, ZOOM_BOOM, _zoomed) * (1.0 - 0.5 * facing_out)


func _place_behind(back: float, physics: PhysicsWorld) -> void:
	_at = _centre
	var out := lerpf(lerpf(SHOULDER, AIM_SHOULDER, _aimed), ZOOM_SHOULDER, _zoomed) * _side
	_advance(physics, _right * out)
	var retreat := _forward * -back
	var done := _advance(physics, retreat)
	if done < 1.0:
		_glide_along(physics.sweep_normal, retreat * (1.0 - done), physics)


func _advance(physics: PhysicsWorld, motion: Vector3) -> float:
	var done := _reach(physics, _at, motion)
	_at += motion * done
	return done


func _glide_along(wall: Vector3, blocked: Vector3, physics: PhysicsWorld) -> void:
	var glide := blocked.slide(wall)
	var sideways := Vector2(glide.dot(_right), glide.y).length()
	if sideways > WIDEST_GLIDE:
		glide *= WIDEST_GLIDE / sideways
	_advance(physics, glide)
	var tight := clampf(1.0 - (_centre - _at).dot(_forward), 0.0, 1.0)
	_advance(physics, _right * 0.4 * tight * (-1.0 if _side < 0.0 else 1.0))


func _swing(physics: PhysicsWorld, dt: float) -> float:
	var away := _at - _centre
	var want := Vector3(away.dot(_right), away.dot(_up), away.dot(_forward))
	var pulling_in := want.z > _offset.z
	_offset = _offset.lerp(want, _ease(20.0 if pulling_in else 7.0, dt))
	var motion := _right * _offset.x + _up * _offset.y + _forward * _offset.z
	position = _centre + motion * _reach(physics, _centre, motion)
	return away.length()


func _look_over_low_things(covered: bool, pinned: bool, back: float, physics: PhysicsWorld, dt: float) -> void:
	if covered:
		_lift = 0.0
		return
	var over := pinned and _reach(physics, _seat + Vector3.UP * 0.5, _forward * -back) > 0.8
	_lift = Flat.damp(_lift, 1.0 if over else 0.0, 8.0 if over else 2.5, dt)


func _aim_lens(speed: float) -> void:
	position.y += sin(_shake * 40.0) * _shake * 0.05
	basis = Basis(_right, _up, -_forward)
	var open := OPEN_FOV + _sprinting(speed) * SPRINT_FOV + _startle * STARTLED_FOV
	fov = lerpf(open, ZOOM_FOV, _zoomed)


func _ease(rate: float, dt: float) -> float:
	return 1.0 - exp(-rate * dt) if _settled else 1.0


static func _sprinting(speed: float) -> float:
	return clampf((speed - 3.0) / 3.5, 0.0, 1.0)
