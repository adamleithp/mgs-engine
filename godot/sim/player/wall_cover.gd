class_name WallCover
extends Activity

const TURN_RATE := 11.0
const AIM_TURN_RATE := 13.0
const LONGEST_RETURN := 0.7
const NOWHERE := Vector3.INF

var normal: Vector3
var surface: Surface.Kind
var low: bool
var top: float
var edge := 0.0
var _edge_push := 0.0
var _edge_armed := false
var _aiming := false
var _home := NOWHERE
var _returning_for := 0.0


func _init(body: Body, hit: RayHit) -> void:
	normal = Vector3(hit.normal.x, 0.0, hit.normal.z).normalized()
	surface = hit.surface as Surface.Kind
	low = body.feel_wall(-normal, 1.45, 0.5) == null
	if low and body.stance == Stance.Kind.STAND:
		body.stance = Stance.Kind.CROUCH
	var over := body.position - normal * (PlayerTuning.RADIUS + 0.3) + Vector3.UP * 1.6
	var lip := body.physics.ground(over, 1.6)
	top = lip.point.y if lip else body.position.y
	body.stop()


func mode(_body: Body) -> Mode:
	return Mode.COVER


func takes_presses() -> bool:
	return true


func pressed() -> bool:
	return not _aiming and _home == NOWHERE


func edge_direction() -> Vector3:
	return _along() * edge


func throws_over(body: Body) -> bool:
	return (
		_aiming and low and body.stance == Stance.Kind.CROUCH
		and _into_wall(body.facing) > 0.1
		and body.fits(Stance.Kind.STAND, body.position)
	)


func released_by(command: Command) -> bool:
	var wish := command.wish()
	if wish == Vector3.ZERO:
		return false
	return wish.normalized().dot(normal) > 0.45 or (command.sprint and wish.length() > 0.6)


func step(body: Body, command: Command, hands: Command.Hands, dt: float) -> Activity:
	_aiming = hands == Command.Hands.AIMING
	if _aiming:
		_line_up_throw(body, command, dt)
		return null if body.airborne else self
	body.facing = rotate_toward(body.facing, Flat.yaw_of(normal), TURN_RATE * dt)
	if _go_home(body, dt) or _sidle(body, command, dt):
		return null if body.airborne else self
	return null


func _along() -> Vector3:
	return Vector3(-normal.z, 0.0, normal.x)


func _go_home(body: Body, dt: float) -> bool:
	if _home == NOWHERE:
		return false
	_returning_for += dt
	if _returning_for < LONGEST_RETURN and not _glide_to(body, _home, dt):
		return true
	_home = NOWHERE
	return false


func _sidle(body: Body, command: Command, dt: float) -> bool:
	var wish := command.wish().normalized()
	var along := wish.dot(_along())
	var side := 0.0 if absf(along) < 0.3 else signf(along)
	_feel_edge(body, side)
	var pushing := side != 0.0 and edge == side and _edge_armed
	_edge_push = _edge_push + dt if pushing else 0.0
	if _edge_push > PlayerTuning.COVER_PEEK_LEAVE:
		return false

	var base := PlayerTuning.SLOW_SPEED if command.slow else PlayerTuning.NORMAL_SPEED
	var pace := minf(PlayerTuning.COVER_TOP_SPEED, Stance.by_lowness(body.lowness, base) * PlayerTuning.COVER_SPEED)
	var target := _along() * (0.0 if side == 0.0 or edge == side else pace * along)
	var rate := PlayerTuning.ACCEL.x * dt
	body.velocity.x = move_toward(body.velocity.x, target.x, rate)
	body.velocity.z = move_toward(body.velocity.z, target.z, rate)
	body.travel(dt)
	return body.airborne or body.feel_wall(-normal, _probe_height(body), 0.35) != null


func _feel_edge(body: Body, side: float) -> void:
	if side != 0.0:
		if edge != side:
			_edge_armed = false
		edge = 0.0 if _wall_beside(body, side) else side
	elif edge != 0.0:
		_edge_armed = true
		if _wall_beside(body, edge):
			edge = 0.0


func _probe_height(body: Body) -> float:
	return clampf(top - body.position.y - 0.12, 0.4, 0.75) if low else 0.75


func _wall_beside(body: Body, side: float) -> bool:
	var from := body.position + _along() * 0.34 * side + Vector3.UP * _probe_height(body)
	return body.physics.blocked(from, from - normal * (PlayerTuning.RADIUS + 0.4))


func _into_wall(yaw: float) -> float:
	return -Flat.heading(yaw).dot(normal)


func _line_up_throw(body: Body, command: Command, dt: float) -> void:
	if _home == NOWHERE:
		_home = body.position
	_returning_for = 0.0
	body.facing = rotate_toward(body.facing, command.yaw, AIM_TURN_RATE * dt)
	_glide_to(body, _home + _throwing_offset(command.yaw), dt)


func _throwing_offset(yaw: float) -> Vector3:
	if low or _into_wall(yaw) <= 0.1:
		return Vector3.ZERO
	if edge == 0.0:
		return normal * PlayerTuning.COVER_STEP_BACK
	var out := edge_direction()
	var throwing_arm := Vector3(-cos(yaw), 0.0, sin(yaw))
	var far_arm := 0.0 if out.dot(throwing_arm) > 0.0 else PlayerTuning.COVER_STEP_OUT_FAR_ARM
	return out * (PlayerTuning.COVER_STEP_OUT + far_arm)


func _glide_to(body: Body, to: Vector3, dt: float) -> bool:
	var way := Vector3(to.x - body.position.x, 0.0, to.z - body.position.z)
	var distance := way.length()
	var pace := 0.0 if distance < 0.015 else minf(minf(PlayerTuning.COVER_STEP_SPEED, distance / dt), 0.4 + distance * 9.0)
	body.velocity.x = way.normalized().x * pace
	body.velocity.z = way.normalized().z * pace
	body.travel(dt)
	return distance < 0.04
