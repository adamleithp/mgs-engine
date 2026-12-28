class_name GodCamera
extends Camera3D

const NEAREST := 3.0
const FURTHEST := 220.0
const ZOOM_STEP := 1.12
const TURN_RATE := 0.005
const KEY_TURN := 1.8
const KEY_PAN := 0.9
const LOWEST_PITCH := 0.08
const HIGHEST_PITCH := 1.5
const FLAT_PITCH := PI / 2.0
const SETTLE := 14.0
const LENS := 50.0
const PAN_GESTURE := 0.012

var overhead := false

var _level: Level
var _pivot := Vector3.ZERO
var _yaw := 0.0
var _pitch := 0.95
var _reach := 90.0
var _shown_pivot := Vector3.ZERO
var _shown_yaw := 0.0
var _shown_pitch := 0.95
var _shown_reach := 90.0


func _init(level: Level) -> void:
	_level = level
	fov = LENS
	near = 0.2
	far = 1200.0
	_jump()


func step(delta: float, keys: Vector2, turning: float, hurried: bool) -> bool:
	if keys != Vector2.ZERO:
		_slide(keys * _reach * KEY_PAN * delta * (2.5 if hurried else 1.0))
	_yaw += turning * KEY_TURN * delta
	return _ease(delta)


func turn(by: Vector2) -> void:
	_yaw -= by.x * TURN_RATE
	if not overhead:
		_pitch = clampf(_pitch + by.y * TURN_RATE, LOWEST_PITCH, HIGHEST_PITCH)


func drag(by: Vector2, view_height: float) -> void:
	_slide(-by * _metres_per_pixel(view_height))


func swipe(by: Vector2) -> void:
	_slide(by * _reach * PAN_GESTURE)


func zoom(steps: float, under: Vector3) -> void:
	var before := _reach
	_reach = clampf(_reach * pow(ZOOM_STEP, steps), NEAREST, FURTHEST)
	if under.is_finite():
		_pivot += (under - _pivot) * (1.0 - _reach / before)
	_ground_pivot()


func frame(at: Vector2, closer_than: float) -> void:
	_pivot = _level.standing_at(at)
	_reach = minf(_reach, closer_than)


func whole_level() -> void:
	_pivot = Vector3.ZERO
	_reach = _level.half_size * 2.1


func toggle_overhead() -> void:
	overhead = not overhead


func view() -> Dictionary:
	return {pivot = _pivot, yaw = _yaw, pitch = _pitch, reach = _reach, overhead = overhead}


func restore(held: Dictionary) -> void:
	_pivot = held.pivot
	_yaw = held.yaw
	_pitch = held.pitch
	_reach = held.reach
	overhead = held.overhead
	_jump()


func ground_under(screen: Vector2) -> Vector3:
	var from := project_ray_origin(screen)
	var along := project_ray_normal(screen)
	var reach := 0.0
	var step_length := 1.0
	while reach < far:
		var at := from + along * reach
		if maxf(absf(at.x), absf(at.z)) <= _level.half_size and at.y <= _level.stand_height(at.x, at.z):
			if step_length < 0.02:
				return at
			reach -= step_length
			step_length *= 0.2
		reach += step_length
		if step_length == 1.0 and along.y >= 0.0 and at.y > 60.0:
			break
	return Vector3.INF


func _slide(by: Vector2) -> void:
	var turned := by.rotated(-_yaw)
	_pivot.x += turned.x
	_pivot.z += turned.y
	_ground_pivot()


func _ground_pivot() -> void:
	var edge := _level.half_size
	_pivot.x = clampf(_pivot.x, -edge, edge)
	_pivot.z = clampf(_pivot.z, -edge, edge)
	_pivot.y = _level.height(_pivot.x, _pivot.z)


func _metres_per_pixel(view_height: float) -> float:
	return 2.0 * _reach * tan(deg_to_rad(LENS) * 0.5) / view_height


func _ease(delta: float) -> bool:
	var held := global_transform
	var share := 1.0 - exp(-SETTLE * delta)
	_shown_pivot = _shown_pivot.lerp(_pivot, share)
	_shown_yaw = lerp_angle(_shown_yaw, _yaw, share)
	_shown_pitch = lerpf(_shown_pitch, FLAT_PITCH if overhead else _pitch, share)
	_shown_reach = lerpf(_shown_reach, _reach, share)
	_place()
	return not held.is_equal_approx(global_transform)


func _jump() -> void:
	_shown_pivot = _pivot
	_shown_yaw = _yaw
	_shown_pitch = FLAT_PITCH if overhead else _pitch
	_shown_reach = _reach
	_place()


func _place() -> void:
	var turned := Basis(Vector3.UP, _shown_yaw) * Basis(Vector3.RIGHT, -_shown_pitch)
	var at := _shown_pivot + turned.z * _shown_reach
	at.y = maxf(at.y, _level.height(at.x, at.z) + 0.5)
	transform = Transform3D(turned, at)
