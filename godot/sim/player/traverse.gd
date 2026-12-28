class_name Traverse
extends Activity

enum Kind { VAULT, MANTLE, CLIMB }

const SHIN_TO_CHEST: Array[float] = [0.38, 0.7, 1.05]
const PASSING_HEIGHT := 0.42
const PASSING_RADIUS := 0.24

var kind: Kind
var from: Vector3
var lip: Vector3
var to: Vector3
var duration: float
var exit_speed: float
var end_stance: Stance.Kind
var time := 0.0


static func plan(body: Body, ahead: Vector3) -> Traverse:
	var obstacle := Obstacle.read(body, ahead)
	if not obstacle:
		return null
	var vault := _plan_vault(body, obstacle) if obstacle.rise <= PlayerTuning.VAULT_MAX else null
	return vault if vault else _plan_climb(body, obstacle)


func begin(body: Body) -> Traverse:
	body.facing = Flat.yaw_of(to - from)
	body.stop()
	body.events.add(SimEvent.Type.TRAVERSE)
	return self


func mode(_body: Body) -> Mode:
	return Mode.VAULT


func progress() -> float:
	return minf(1.0, time / duration)


func step(body: Body, _command: Command, _hands: Command.Hands, dt: float) -> Activity:
	time += dt
	var before := body.position
	body.position = _point_at(progress())
	body.velocity = (body.position - before) / dt
	body.velocity.y = 0.0
	if time < duration:
		return self
	body.position = to
	body.stance = end_stance
	body.drive(exit_speed, body.facing)
	return null


func _point_at(u: float) -> Vector3:
	var over := kind == Kind.VAULT
	var rise_ends := 0.42 if over else 0.62
	var fall_starts := 0.55 if over else 0.62
	var across := smoothstep(0.12, 0.95, u) if over else smoothstep(0.4, 1.0, u)
	var crest := lip.y + (0.06 if over else 0.03)
	var at := from.lerp(to, across)
	at.y = lerpf(from.y, crest, smoothstep(0.0, rise_ends, u)) if u < rise_ends else lerpf(crest, to.y, smoothstep(fall_starts, 1.0, u))
	return at


static func _plan_vault(body: Body, obstacle: Obstacle) -> Traverse:
	var physics := body.physics
	var ends := Stance.Kind.STAND if body.stance == Stance.Kind.STAND else Stance.Kind.CROUCH
	var depth := 0.25
	while depth <= 1.3:
		var floor_beyond := physics.ground(obstacle.at(depth, obstacle.lip_y + 0.3), 4.0)
		if floor_beyond and floor_beyond.point.y > obstacle.lip_y - 0.35:
			depth += 0.15
			continue
		if not floor_beyond or floor_beyond.point.y < body.position.y - 1.8:
			return null
		var under := physics.ground(obstacle.at(depth + PlayerTuning.RADIUS + 0.12, obstacle.lip_y + 0.3), 4.0)
		if not under or under.point.y > obstacle.lip_y - 0.3:
			return null
		var clear := (
			body.fits(ends, under.point)
			and physics.sphere_clear(obstacle.at(depth, obstacle.over), PASSING_RADIUS)
			and not physics.blocked(obstacle.at(0.1, obstacle.over), obstacle.at(depth + 0.3, obstacle.over))
		)
		if not clear:
			return null
		return _over(body, obstacle, Kind.VAULT, under.point, ends, 0.62 + obstacle.rise * 0.18, 2.6)
	return null


static func _plan_climb(body: Body, obstacle: Obstacle) -> Traverse:
	var top := body.physics.ground(obstacle.at(PlayerTuning.RADIUS + 0.1, obstacle.lip_y + 0.4), 0.8)
	if not top:
		return null
	var ends := Stance.Kind.CROUCH
	if body.stance == Stance.Kind.STAND and body.fits(Stance.Kind.STAND, top.point):
		ends = Stance.Kind.STAND
	elif not body.fits(Stance.Kind.CROUCH, top.point):
		return null
	if obstacle.rise > PlayerTuning.VAULT_MAX:
		return _over(body, obstacle, Kind.CLIMB, top.point, ends, 1.25, 0.6)
	return _over(body, obstacle, Kind.MANTLE, top.point, ends, 0.7 + obstacle.rise * 0.15, 0.6)


static func _over(body: Body, obstacle: Obstacle, how: Kind, goal: Vector3, ends: Stance.Kind, takes: float, leaves_at: float) -> Traverse:
	var made := Traverse.new()
	made.kind = how
	made.from = body.position
	made.lip = obstacle.at(0.06, obstacle.lip_y)
	made.to = goal
	made.duration = takes
	made.exit_speed = leaves_at
	made.end_stance = ends
	return made


class Obstacle:
	extends RefCounted

	var lip_y: float
	var rise: float
	var over: float
	var _face: Vector3
	var _into: Vector3

	static func read(body: Body, ahead: Vector3) -> Obstacle:
		var wall := _nearest_wall(body, ahead)
		if not wall:
			return null
		var found := Obstacle.new()
		found._face = wall.point
		found._into = -Vector3(wall.normal.x, 0.0, wall.normal.z).normalized()
		if found._into.dot(ahead) < 0.6:
			return null
		return found if found._measure(body) else null

	func at(depth: float, y: float) -> Vector3:
		return Vector3(_face.x + _into.x * depth, y, _face.z + _into.z * depth)

	func _measure(body: Body) -> bool:
		var physics := body.physics
		var probe := at(0.12, body.position.y + PlayerTuning.CLIMB_MAX + 0.15)
		if not physics.sphere_clear(probe, 0.05):
			return false
		var top := physics.ground(probe, 2.4)
		if not top or top.normal.y < 0.7:
			return false
		lip_y = top.point.y
		rise = lip_y - body.position.y
		over = lip_y + PASSING_HEIGHT
		return (
			rise >= PlayerTuning.VAULT_MIN
			and rise <= PlayerTuning.CLIMB_MAX
			and physics.sphere_clear(Vector3(body.position.x, over, body.position.z), PASSING_RADIUS)
			and physics.sphere_clear(at(0.1, over), PASSING_RADIUS)
		)

	static func _nearest_wall(body: Body, ahead: Vector3) -> RayHit:
		var reach := 0.75 + body.speed() * 0.13
		var nearest: RayHit = null
		for shin_to_chest in SHIN_TO_CHEST:
			var hit := body.feel_wall(ahead, shin_to_chest, reach)
			if hit and (not nearest or hit.distance < nearest.distance):
				nearest = hit
		return nearest
