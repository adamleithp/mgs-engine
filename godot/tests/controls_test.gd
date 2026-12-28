extends TestCase

var _controls := Controls.new()
var _asked: Array[StringName] = []


func _init() -> void:
	Bindings.install()
	_controls.asked.connect(func(what: StringName) -> void: _asked.append(what))


func test_a_press_reaches_the_game_once() -> void:
	_key(KEY_SPACE)
	check(_command().pressing(Command.Press.ACTION), "acts")
	check(not _command().pressing(Command.Press.ACTION), "only once")


func test_tapping_crouches_and_holding_lies_down() -> void:
	_key(KEY_C)
	_controls.update(0.1)
	_key(KEY_C, false)
	same(_command().pressed, Command.Press.CROUCH, "a tap crouches")
	_key(KEY_C)
	_controls.update(0.3)
	same(_command().pressed, Command.Press.PRONE, "holding lies down")
	_key(KEY_C, false)
	same(_command().pressed, 0, "letting go does nothing more")


func test_any_other_button_during_a_throw_only_cancels_it() -> void:
	for key: Key in [KEY_C, KEY_Z, KEY_SPACE, KEY_E, KEY_B, KEY_Q, KEY_TAB, KEY_ESCAPE, KEY_3]:
		_controls.release_all()
		_command()
		_mouse(MOUSE_BUTTON_LEFT)
		_controls.throwing = true
		_key(key)
		var command := _command()
		same(command.pressed, Command.Press.CANCEL, "%s cancels" % OS.get_keycode_string(key))
		check(not command.aim, "%s stops aiming" % OS.get_keycode_string(key))
		_key(key, false)
	check(_asked.is_empty(), "nothing else happens")
	check(not _controls.dressing, "the switcher stays shut")


func test_escape_asks_to_leave_once_no_throw_is_held() -> void:
	_key(KEY_ESCAPE)
	same(_asked, [Bindings.ESCAPE] as Array[StringName], "asks to leave")


func test_direction_keys_choose_while_the_switcher_is_open() -> void:
	_key(KEY_TAB)
	_key(KEY_S)
	_key(KEY_D)
	same(_asked, [Bindings.NEXT_UNIFORM, Bindings.NEXT_ITEM] as Array[StringName], "steers the switcher")
	_key(KEY_TAB, false)
	check(not _controls.dressing, "letting go closes it")


func test_letting_go_of_everything_cancels_a_throw() -> void:
	_mouse(MOUSE_BUTTON_LEFT)
	check(_command().aim, "aims")
	_controls.release_all()
	var command := _command()
	check(not command.aim and command.pressing(Command.Press.CANCEL), "cancels")


func test_sprint_lasts_while_held() -> void:
	_key(KEY_SHIFT)
	check(_command().sprint and _command().sprint, "sprints")
	_key(KEY_SHIFT, false)
	check(not _command().sprint, "stops")


func test_time_drops_quickly_and_recovers_gently() -> void:
	var tempo := Tempo.new()
	check(_run(tempo, false, true, 0.15) < 0.45, "slows for a close call")
	check(_run(tempo, false, false, 0.15) < 0.85, "recovers gently")
	near(_run(tempo, false, false, 1.0), 1.0, 0.01, "recovers fully")
	near(_run(tempo, true, true, 1.0), Tempo.DRESSING, 0.01, "dressing is slowest")


func _run(tempo: Tempo, dressing: bool, close_call: bool, seconds: float) -> float:
	for i in roundi(seconds * 60.0):
		tempo.update(dressing, close_call, 1.0 / 60.0)
	return tempo.speed


func _command() -> Command:
	return _controls.command(0.0, 0.0)


func _key(key: Key, down := true) -> void:
	var event := InputEventKey.new()
	event.physical_keycode = key
	event.pressed = down
	_controls.take(event)


func _mouse(button: MouseButton) -> void:
	var event := InputEventMouseButton.new()
	event.button_index = button
	event.pressed = true
	_controls.take(event)
