class_name Player
extends Body

var _locomotion := Locomotion.new()
var _activity: Activity = _locomotion


func mode() -> Activity.Mode:
	return _activity.mode(self)


func cover() -> WallCover:
	return _activity as WallCover


func traverse() -> Traverse:
	return _activity as Traverse


func dive() -> Dive:
	return _activity as Dive


func roll() -> Roll:
	return _activity as Roll


func sneaking() -> bool:
	return stance != Stance.Kind.STAND or cover() != null


func hands_free() -> bool:
	return mode() == Activity.Mode.GROUND or mode() == Activity.Mode.COVER


func backdrop() -> Surface.Kind:
	var against := cover()
	return against.surface if against and against.pressed() else surface


func place(x: float, z: float, yaw: float) -> void:
	put_at(x, z, yaw)
	_locomotion.reset()
	_activity = _locomotion


func set_stance(next: Stance.Kind) -> bool:
	if next == stance:
		return true
	if not _take_stance(next):
		return false
	var against := cover()
	if against and (next == Stance.Kind.PRONE or (next == Stance.Kind.STAND and against.low)):
		_leave_cover()
	return true


func step(command: Command, hands: Command.Hands, dt: float) -> void:
	landing = maxf(0.0, landing - dt * 2.2)
	_locomotion.rest(dt)
	var started := _press(command) if _activity.takes_presses() else null
	if started:
		_activity = started
	else:
		_advance(command, hands, dt)
	var against := cover()
	var rise := PlayerTuning.THROW_OVER_RISE if against and against.throws_over(self) else 0.0
	_settle(stance - rise, dt)


func _advance(command: Command, hands: Command.Hands, dt: float) -> void:
	if hands != Command.Hands.AIMING and cover() and cover().released_by(command):
		_leave_cover()
	var next := _activity.step(self, command, hands, dt)
	if next:
		_activity = next
	elif cover():
		_leave_cover()
	else:
		_activity = _locomotion


func _leave_cover() -> void:
	_locomotion.delay_cover()
	_activity = _locomotion


func _press(command: Command) -> Activity:
	if command.pressing(Command.Press.CROUCH):
		set_stance(Stance.Kind.STAND if stance == Stance.Kind.CROUCH else Stance.Kind.CROUCH)
	elif command.pressing(Command.Press.PRONE):
		set_stance(Stance.Kind.CROUCH if stance == Stance.Kind.PRONE else Stance.Kind.PRONE)
	elif command.pressing(Command.Press.ACTION):
		return _act(command)
	return null


func _act(command: Command) -> Activity:
	var wish := command.wish()
	if stance == Stance.Kind.PRONE:
		var side := angle_difference(facing, Flat.yaw_of(wish))
		var sideways := wish != Vector3.ZERO and absf(side) > 0.6 and absf(side) < 2.5
		return Roll.new(self, signf(side)) if sideways else null
	if airborne:
		return null
	var against := cover()
	var ahead := Flat.heading(facing)
	if against:
		ahead = -against.normal
	elif wish != Vector3.ZERO:
		ahead = wish.normalized()
	var over := Traverse.plan(self, ahead)
	if over:
		return over.begin(self)
	if speed() <= PlayerTuning.DIVE_FROM:
		if against or wish.length() < PlayerTuning.DIVE_INTENT:
			return null
		facing = Flat.yaw_of(wish)
	return Dive.new(self)
