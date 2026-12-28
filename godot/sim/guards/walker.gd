class_name Walker
extends RefCounted

const ARRIVED := 0.35
const NO_WAY_AFTER := 1.2

var position := Vector3.ZERO
var facing := 0.0
var speed := 0.0
var gait := 0.0

var _physics: PhysicsWorld
var _nav: NavMap
var _path := PackedVector2Array()
var _next := 0
var _rethink_in := 0.0
var _stuck_for := 0.0


func _init(physics: PhysicsWorld, nav: NavMap) -> void:
	_physics = physics
	_nav = nav


func stand_at(at: Vector3, yaw: float) -> void:
	position = at
	facing = yaw
	speed = 0.0
	_stuck_for = 0.0
	forget_path()


func follow(at: Vector3, yaw: float, pace: float, dt: float) -> void:
	position = at
	facing = yaw
	speed = pace
	_advance_gait(dt)


func forget_path() -> void:
	_path.clear()
	_next = 0
	_rethink_in = 0.0


func distance_to(at: Vector3) -> float:
	return Flat.distance(position, at)


func face(at: Vector3, turn: float) -> void:
	facing = rotate_toward(facing, Flat.yaw_of(at - position), turn)


func stay(dt: float) -> void:
	_rethink_in -= dt
	_stuck_for = 0.0
	speed = 0.0
	_feel_ground()


func walk(goal: Vector3, pace: Pace, dt: float) -> bool:
	_rethink_in -= dt
	if _find_way(goal, pace):
		_stuck_for = 0.0
		_stride(pace, dt)
	else:
		_stuck_for += dt
		speed = 0.0
	_feel_ground()
	_advance_gait(dt)
	if _stuck_for <= NO_WAY_AFTER:
		return true
	_stuck_for = 0.0
	return false


func close_in(goal: Vector3, yaw: float, pace: Pace, dt: float) -> bool:
	var before := position
	position = position.move_toward(goal, pace.speed * dt)
	facing = rotate_toward(facing, yaw, pace.turn_rate * dt)
	speed = Flat.distance(before, position) / dt
	_advance_gait(dt)
	return position.is_equal_approx(goal) and absf(angle_difference(facing, yaw)) < 0.01


func _find_way(goal: Vector3, pace: Pace) -> bool:
	if _rethink_in <= 0.0 and (pace.chasing or _next >= _path.size()):
		var found := _nav.path(_flat(position), _flat(goal))
		if not found.is_empty():
			_path = found
			_next = 0
		_rethink_in = pace.rethink_every
	while _next < _path.size() and _flat(position).distance_to(_path[_next]) < ARRIVED:
		_next += 1
	return _next < _path.size()


func _stride(pace: Pace, dt: float) -> void:
	var next := Vector3(_path[_next].x, position.y, _path[_next].y)
	var off := absf(angle_difference(facing, Flat.yaw_of(next - position)))
	face(next, pace.turn_rate * dt)
	speed = pace.speed * clampf(1.4 - off, 0.0, 1.0)
	position = position.move_toward(next, speed * dt)


func _feel_ground() -> void:
	var under := _physics.ground(position + Vector3.UP * 0.9, 4.0)
	if under:
		position.y = under.point.y


func _advance_gait(dt: float) -> void:
	gait = fposmod(gait + speed * dt / Stance.stride_length(0.0, speed), 1.0)


static func _flat(at: Vector3) -> Vector2:
	return Vector2(at.x, at.z)
