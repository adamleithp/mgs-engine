class_name Disguise
extends RefCounted

const LONG_AGO := 99.0
const SETTLE := 0.6
const AMBLE := 0.65
const BLEAT_HEARD := 15.0
const BLEAT_EVERY := 1.4
const SHEDS := Command.Press.DISGUISE | Command.Press.CROUCH | Command.Press.PRONE | Command.Press.ACTION

var worn := false
var time := LONG_AGO
var since_bleat := LONG_AGO

var _player: Player
var _events: SimEvents
var _bleat_held := false


func _init(player: Player, events: SimEvents) -> void:
	_player = player
	_events = events


func convincing() -> bool:
	return worn and time >= SETTLE


func reset() -> void:
	worn = false
	_bleat_held = false
	time = LONG_AGO
	since_bleat = LONG_AGO


func restrict(command: Command, hands: Command.Hands, dt: float) -> void:
	time += dt
	since_bleat += dt
	if not worn:
		if command.pressing(Command.Press.DISGUISE) and hands == Command.Hands.FREE:
			_put_on()
		if worn:
			_graze(command)
	elif command.pressed & SHEDS or _player.mode() != Activity.Mode.GROUND:
		_change(false)
		command.aim = false
		command.pressed &= ~Command.Press.INTERACT
	else:
		_graze(command)


func _put_on() -> void:
	if _player.mode() == Activity.Mode.GROUND and _player.set_stance(Stance.Kind.CROUCH):
		_change(true)


func _change(on: bool) -> void:
	worn = on
	time = 0.0
	_bleat_held = true
	_events.add(SimEvent.Type.DISGUISE_ON if on else SimEvent.Type.DISGUISE_OFF)


func _graze(command: Command) -> void:
	if command.aim and not _bleat_held and since_bleat >= BLEAT_EVERY:
		since_bleat = 0.0
		_events.add(SimEvent.Type.BLEAT)
	_bleat_held = command.aim
	command.move *= 1.0 if command.sprint else AMBLE
	command.pressed = 0
	command.sprint = false
	command.slow = false
	command.aim = false
