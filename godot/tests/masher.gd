class_name Masher
extends RefCounted

const ODDS: Dictionary[Command.Press, float] = {
	Command.Press.CROUCH: 0.008,
	Command.Press.PRONE: 0.006,
	Command.Press.ACTION: 0.02,
	Command.Press.INTERACT: 0.05,
	Command.Press.DISGUISE: 0.002,
	Command.Press.CANCEL: 0.004,
}
const CAREFUL_WHILE_AIMING := 0.08

var _random := RandomNumberGenerator.new()
var _held := Command.new()
var _heading := 0.0
var _left := 0


func _init(seed_value: int) -> void:
	_random.seed = seed_value


func next() -> Command:
	_left -= 1
	if _left < 0:
		_change_mind()
	var made := Command.new()
	made.copy(_held)
	made.yaw = _heading + sin(_left * 0.05) * 0.4
	for press in ODDS:
		if _random.randf() < ODDS[press] * (CAREFUL_WHILE_AIMING if made.aim else 1.0):
			made.pressed |= press
	return made


func _change_mind() -> void:
	_left = _random.randi_range(5, 115)
	_heading = _random.randf() * TAU
	_held.move = Vector2.from_angle(_random.randf() * TAU) * ([0.0, 0.4, 1.0, 1.0, 1.0, 1.0, 1.0][_random.randi_range(0, 6)] as float)
	_held.pitch = _random.randf_range(-0.6, 0.9)
	_held.aim = _random.randf() < 0.25
	_held.sprint = _random.randf() < 0.4
	_held.slow = _random.randf() < 0.15
