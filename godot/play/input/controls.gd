class_name Controls
extends RefCounted

signal looked(turn: Vector2)
signal asked(what: StringName)
signal chose_uniform(index: int)

const HOLD_TO_LIE_DOWN := 0.28
const MOUSE_TURN := 0.0022
const ZOOMED_MOUSE_TURN := 0.0011
const STICK_TURN := Vector2(3.0, 2.1)
const ZOOMED_STICK_TURN := Vector2(1.3, 0.91)
const KEEPS_RUNNING := 0.5
const PRESSES: Dictionary[StringName, Command.Press] = {
	Bindings.PRONE: Command.Press.PRONE,
	Bindings.ACTION: Command.Press.ACTION,
	Bindings.INTERACT: Command.Press.INTERACT,
	Bindings.DISGUISE: Command.Press.DISGUISE,
}
const SHORTCUTS: Array[StringName] = [
	Bindings.SENSE, Bindings.SHOULDER, Bindings.PAUSE,
	Bindings.NEXT_UNIFORM, Bindings.PREVIOUS_UNIFORM, Bindings.NEXT_ITEM, Bindings.PREVIOUS_ITEM,
]
const STEERS: Dictionary[StringName, StringName] = {
	Bindings.FORWARD: Bindings.PREVIOUS_UNIFORM,
	Bindings.BACK: Bindings.NEXT_UNIFORM,
	Bindings.LEFT: Bindings.PREVIOUS_ITEM,
	Bindings.RIGHT: Bindings.NEXT_ITEM,
}
const WHEEL: Dictionary[MouseButton, StringName] = {
	MOUSE_BUTTON_WHEEL_UP: Bindings.PREVIOUS_UNIFORM,
	MOUSE_BUTTON_WHEEL_DOWN: Bindings.NEXT_UNIFORM,
	MOUSE_BUTTON_WHEEL_LEFT: Bindings.PREVIOUS_ITEM,
	MOUSE_BUTTON_WHEEL_RIGHT: Bindings.NEXT_ITEM,
}
const KEEPS_AIM: Array[StringName] = [
	Bindings.AIM, Bindings.SPRINT, Bindings.RUN_TOGGLE, Bindings.SLOW,
	Bindings.FORWARD, Bindings.BACK, Bindings.LEFT, Bindings.RIGHT,
]

var throwing := false
var dressing := false

var _pressed := 0
var _held: Dictionary[StringName, bool] = {}
var _stance_held := -1.0
var _slow := false
var _running := false


func take(event: InputEvent) -> void:
	var motion := event as InputEventMouseMotion
	if motion:
		looked.emit(motion.relative * (ZOOMED_MOUSE_TURN if holding(Bindings.ZOOM) else MOUSE_TURN))
		return
	var stick := event as InputEventJoypadMotion
	if event.is_echo() or (stick and stick.axis < JOY_AXIS_TRIGGER_LEFT):
		return
	var button := event as InputEventMouseButton
	if button and dressing and button.pressed and WHEEL.has(button.button_index):
		asked.emit(WHEEL[button.button_index])
		return
	var action := Bindings.action_of(event)
	if not action:
		_take_other_key(event as InputEventKey)
	elif event.is_action_pressed(action):
		if not _held.get(action, false):
			_held[action] = true
			_down(action)
	elif event.is_action_released(action):
		_held.erase(action)
		_up(action)


func holding(action: StringName) -> bool:
	return _held.get(action, false)


func cancel_throw() -> void:
	_held.erase(Bindings.AIM)
	_pressed |= Command.Press.CANCEL


func release_all() -> void:
	_held.clear()
	_stance_held = -1.0
	_running = false
	dressing = false
	_pressed = Command.Press.CANCEL


func update(dt: float) -> void:
	_turn_with_stick(dt)
	if _running and _move().length() < KEEPS_RUNNING:
		_running = false
	if _stance_held < 0.0:
		return
	_stance_held += dt
	if _stance_held > HOLD_TO_LIE_DOWN:
		_stance_held = -1.0
		_pressed |= Command.Press.PRONE


func command(yaw: float, pitch: float) -> Command:
	var made := Command.new()
	made.move = Vector2.ZERO if dressing else _move()
	made.yaw = yaw
	made.pitch = pitch
	made.aim = holding(Bindings.AIM)
	made.sprint = _running or holding(Bindings.SPRINT)
	made.slow = _slow
	made.pressed = _pressed
	_pressed = 0
	return made


func _take_other_key(key: InputEventKey) -> void:
	if not key or not key.pressed:
		return
	if throwing:
		cancel_throw()
	elif key.physical_keycode >= KEY_1 and key.physical_keycode < KEY_1 + Uniforms.NAMES.size():
		chose_uniform.emit(key.physical_keycode - KEY_1)


func _down(action: StringName) -> void:
	if throwing and not KEEPS_AIM.has(action):
		cancel_throw()
	elif PRESSES.has(action):
		_pressed |= PRESSES[action]
	elif dressing and STEERS.has(action):
		asked.emit(STEERS[action])
	elif SHORTCUTS.has(action) or action == Bindings.ESCAPE:
		asked.emit(action)
	elif action == Bindings.STANCE:
		_stance_held = 0.0
	elif action == Bindings.SLOW:
		_slow = not _slow
	elif action == Bindings.RUN_TOGGLE:
		_running = not _running
	elif action == Bindings.SWITCHER:
		dressing = true


func _up(action: StringName) -> void:
	if action == Bindings.SWITCHER:
		dressing = false
	elif action == Bindings.STANCE:
		if _stance_held >= 0.0:
			_pressed |= Command.Press.CROUCH
		_stance_held = -1.0


func _move() -> Vector2:
	return Input.get_vector(Bindings.LEFT, Bindings.RIGHT, Bindings.BACK, Bindings.FORWARD, Bindings.DEAD_ZONE)


func _turn_with_stick(dt: float) -> void:
	var stick := Input.get_vector(Bindings.LOOK_LEFT, Bindings.LOOK_RIGHT, Bindings.LOOK_UP, Bindings.LOOK_DOWN, Bindings.DEAD_ZONE)
	if stick != Vector2.ZERO:
		looked.emit(stick * stick.abs() * (ZOOMED_STICK_TURN if holding(Bindings.ZOOM) else STICK_TURN) * dt)
