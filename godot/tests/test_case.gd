class_name TestCase
extends RefCounted

const FORWARD := Vector2(0.0, 1.0)
const LEFT := Vector2(-1.0, 0.0)
const RIGHT := Vector2(1.0, 0.0)
const BACK := Vector2(0.0, -1.0)

var failures: PackedStringArray = []


func check(passed: bool, what: String) -> void:
	if not passed:
		failures.append(what)


func near(value: float, wanted: float, within: float, what: String) -> void:
	check(absf(value - wanted) <= within, "%s: got %.3f, wanted %.3f" % [what, value, wanted])


func same(value: Variant, wanted: Variant, what: String) -> void:
	var matches: bool = value == wanted
	check(matches, "%s: got %s, wanted %s" % [what, value, wanted])


func block(x: float, z: float, w: float, h: float, d: float, raise := 0.0) -> AABB:
	return AABB(Vector3(x - w * 0.5, raise, z - d * 0.5), Vector3(w, h, d))


func play(field: Field, blocks: Array[AABB] = []) -> Sim:
	var sim := Sim.new(field.open(), field.spawn)
	for solid in blocks:
		var shape := BoxShape3D.new()
		shape.size = solid.size
		sim.physics.add_solid(shape, Transform3D(Basis.IDENTITY, solid.get_center()), Surface.Kind.CONCRETE)
	sim.reset(field.spawn)
	return sim


func go(move := Vector2.ZERO) -> Command:
	var command := Command.new()
	command.move = move
	return command


func sprint(move := FORWARD) -> Command:
	var command := go(move)
	command.sprint = true
	return command


func slowly(move := FORWARD) -> Command:
	var command := go(move)
	command.slow = true
	return command


func pressing(press: Command.Press, move := Vector2.ZERO) -> Command:
	var command := go(move)
	command.pressed = press
	return command


func aim(yaw := 0.0, pitch := 0.0) -> Command:
	var command := facing(yaw, pitch)
	command.aim = true
	return command


func facing(yaw: float, pitch := 0.0, move := Vector2.ZERO) -> Command:
	var command := go(move)
	command.yaw = yaw
	command.pitch = pitch
	return command


func hold(sim: Sim, how: Command, seconds: float, each := Callable()) -> void:
	for i in maxi(1, roundi(seconds * LevelClock.TICKS_PER_SECOND)):
		var command := Command.new()
		command.move = how.move
		command.yaw = how.yaw
		command.pitch = how.pitch
		command.aim = how.aim
		command.sprint = how.sprint
		command.slow = how.slow
		command.pressed = how.pressed if i == 0 else 0
		sim.step(command)
		if each.is_valid():
			each.call()
