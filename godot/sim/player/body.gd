class_name Body
extends RefCounted

const FOOTSTEP_LOUDNESS: Array[float] = [0.9, 1.25, 0.8, 1.3, 1.0, 1.1, 1.5]
const GROUND_PRESS := 0.0005
const STEP_CARRY := 0.32
const WALKABLE := 0.68

var position := Vector3.ZERO
var velocity := Vector3.ZERO
var facing := 0.0
var stance := Stance.Kind.STAND
var lowness := 0.0
var airborne := false
var surface := Surface.Kind.GRASS
var gait := 0.0
var still_for := 0.0
var landing := 0.0
var reversing := false

var physics: PhysicsWorld
var lying: LyingSpace
var events: SimEvents
var _level: Level
var _capsules: Array[RID] = []
var _step_carry := 0.0


func _init(level: Level, world: PhysicsWorld, announcements: SimEvents) -> void:
	_level = level
	physics = world
	events = announcements
	lying = LyingSpace.new(world)
	for kind: int in Stance.Kind.values():
		_capsules.append(world.add_player(PlayerTuning.HEIGHT[kind], PlayerTuning.RADIUS))


func speed() -> float:
	return Flat.length(velocity)


func height() -> float:
	return Stance.by_lowness(lowness, PlayerTuning.SILHOUETTE)


func put_at(x: float, z: float, yaw: float) -> void:
	var at := _level.standing_at(Vector2(x, z))
	var under := physics.landing(at)
	position = under.point if under else at
	velocity = Vector3.ZERO
	facing = yaw
	stance = Stance.Kind.STAND
	airborne = false
	reversing = false
	lowness = 0.0
	landing = 0.0
	still_for = 0.0
	gait = 0.0
	_step_carry = 0.0
	if under:
		surface = _surface_of(under)


func fits(kind: Stance.Kind, at: Vector3) -> bool:
	return physics.body_clear(at, PlayerTuning.HEIGHT[kind], PlayerTuning.RADIUS)


func turn(next: float) -> void:
	if stance == Stance.Kind.PRONE and not lying.fits(position, next) and lying.fits(position, facing):
		return
	facing = next


func stop() -> void:
	velocity.x = 0.0
	velocity.z = 0.0


func drive(pace: float, yaw: float) -> void:
	velocity.x = sin(yaw) * pace
	velocity.z = cos(yaw) * pace


func feel_wall(direction: Vector3, at_height: float, reach: float) -> RayHit:
	var hit := physics.ray(position + Vector3.UP * at_height, direction, PlayerTuning.RADIUS + reach)
	if not hit or hit.surface == PhysicsWorld.NO_SURFACE or absf(hit.normal.y) >= 0.25:
		return null
	return hit


func push(want: Vector3, snap: bool) -> void:
	var centre := position + Vector3.UP * PlayerTuning.HEIGHT[stance] * 0.5
	physics.move(_capsules[stance], centre, want, snap)


func fall(dt: float) -> void:
	velocity.y = maxf(velocity.y - PlayerTuning.GRAVITY * dt, -PlayerTuning.MAX_FALL)


func travel(dt: float) -> void:
	var was_air := airborne
	if was_air:
		fall(dt)
	else:
		velocity.y = 0.0

	var carried := _step_carry > 0.0 and not was_air and speed() > 0.05
	if not carried:
		_step_carry = 0.0
	var want := velocity * dt
	if not was_air and not carried:
		want.y = _follow_ground(want)
	if stance == Stance.Kind.PRONE:
		want = lying.clamp_move(position, facing, want)

	var snap := not carried and not was_air
	push(want, snap)
	if _limbs_catch(physics.moved):
		push(Vector3(0.0, minf(0.0, want.y), 0.0), snap)
	var got := physics.moved
	var grounded := physics.grounded
	if carried:
		_step_carry -= Flat.length(got)
	if grounded and not was_air:
		got = _step_up(want, got)

	position += got
	_lose_blocked_speed(got, dt)
	if grounded:
		_touch_down(was_air)
	elif not was_air:
		_leave_ground_over_gap()
	_advance_gait(Flat.length(got))


func read_surface() -> void:
	var under := physics.ground(position + Vector3.UP * 0.4, 1.2)
	if under:
		surface = _surface_of(under)


func drop() -> void:
	if stance == Stance.Kind.PRONE:
		stance = Stance.Kind.CROUCH
	airborne = true


func _settle(target: float, dt: float) -> void:
	var below_crouch := lowness + signf(target - lowness) * 1e-3 > 1.0
	var time := PlayerTuning.CROUCH_PRONE_TIME if below_crouch else PlayerTuning.STAND_CROUCH_TIME
	lowness = move_toward(lowness, target, dt / time)
	still_for = still_for + dt if speed() < 0.08 and not airborne else 0.0


func _take_stance(next: Stance.Kind) -> bool:
	if next == stance:
		return true
	if next == Stance.Kind.PRONE:
		if airborne:
			return false
		var yaw := lying.heading_near(position, facing)
		if is_nan(yaw):
			events.add(SimEvent.Type.NO_FLOOR_ROOM)
			return false
		facing = yaw
	elif next < stance and not fits(next, position):
		events.add(SimEvent.Type.NO_HEADROOM)
		return false
	stance = next
	reversing = false
	return true


func _surface_of(under: RayHit) -> Surface.Kind:
	if under.surface == PhysicsWorld.NO_SURFACE:
		return _level.surface_at(under.point.x, under.point.z)
	return under.surface as Surface.Kind


func _limbs_catch(moved: Vector3) -> bool:
	return stance == Stance.Kind.PRONE and not lying.fits(position + moved, facing) and lying.fits(position, facing)


func _lose_blocked_speed(got: Vector3, dt: float) -> void:
	var actual := got / dt
	if Flat.length(actual) >= speed():
		return
	velocity.x = Flat.damp(velocity.x, actual.x, 25.0, dt)
	velocity.z = Flat.damp(velocity.z, actual.z, 25.0, dt)
	if speed() < 0.02:
		stop()


func _touch_down(was_air: bool) -> void:
	if was_air:
		var impact := -velocity.y
		events.add(SimEvent.Type.LAND).speed = impact
		if impact > 4.0:
			landing = clampf((impact - 3.0) / PlayerTuning.HARD_LANDING, 0.0, 1.0)
		airborne = false
	velocity.y = 0.0
	read_surface()


func _leave_ground_over_gap() -> void:
	if physics.ground(position + Vector3.UP * 0.3, 0.75):
		return
	drop()
	velocity.y = 0.0


func _follow_ground(want: Vector3) -> float:
	var under := physics.ground(position + Vector3.UP * 0.4, 1.2)
	if not under or under.normal.y < WALKABLE:
		return -GROUND_PRESS
	return -(under.normal.x * want.x + under.normal.z * want.z) / under.normal.y - GROUND_PRESS


func _step_up(want: Vector3, got: Vector3) -> Vector3:
	var wanted := Flat.length(want)
	if wanted < 1e-4:
		return got
	var ahead := Vector3(want.x, 0.0, want.z) / wanted
	if got.dot(ahead) > wanted * 0.5:
		return got
	var kerb := physics.ground(position + ahead * (PlayerTuning.RADIUS + 0.08) + Vector3.UP * 0.55, 0.55)
	if not kerb or kerb.normal.y < 0.8:
		return got
	var rise := kerb.point.y - position.y
	if rise < 0.08 or rise > PlayerTuning.STEP_HEIGHT:
		return got
	var next := position + ahead * 0.12 + Vector3.UP * rise
	if not fits(stance, next):
		return got
	_step_carry = STEP_CARRY
	return ahead * wanted + Vector3.UP * rise


func _advance_gait(distance: float) -> void:
	if airborne:
		return
	var foot := floori(gait * 2.0)
	var signed_distance := -distance if reversing else distance
	gait = fposmod(gait + signed_distance / Stance.stride_length(lowness, speed()), 1.0)
	if foot == floori(gait * 2.0) or speed() <= 0.15:
		return
	var step := events.add(SimEvent.Type.STEP)
	step.heard = _footstep_radius()
	step.surface = surface


func _footstep_radius() -> float:
	var v := speed()
	var upright := 1.0 + 0.22 * v * v + 1.1 * v
	var crouched := 0.4 + 0.42 * v * v
	return Stance.by_lowness(lowness, Vector3(upright, crouched, 0.5 * v)) * FOOTSTEP_LOUDNESS[surface]
