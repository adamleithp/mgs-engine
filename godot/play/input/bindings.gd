class_name Bindings

const FORWARD := &"move_forward"
const BACK := &"move_back"
const LEFT := &"move_left"
const RIGHT := &"move_right"
const LOOK_UP := &"look_up"
const LOOK_DOWN := &"look_down"
const LOOK_LEFT := &"look_left"
const LOOK_RIGHT := &"look_right"
const SPRINT := &"sprint"
const RUN_TOGGLE := &"run_toggle"
const SLOW := &"slow"
const STANCE := &"stance"
const PRONE := &"prone"
const ACTION := &"action"
const INTERACT := &"interact"
const DISGUISE := &"disguise"
const SWITCHER := &"switcher"
const AIM := &"aim"
const ZOOM := &"zoom"
const SENSE := &"sense"
const SHOULDER := &"shoulder"
const PAUSE := &"pause"
const ESCAPE := &"escape"
const NEXT_UNIFORM := &"next_uniform"
const PREVIOUS_UNIFORM := &"previous_uniform"
const NEXT_ITEM := &"next_item"
const PREVIOUS_ITEM := &"previous_item"

const DEAD_ZONE := 0.14

const KEYS: Dictionary[StringName, Array] = {
	FORWARD: [KEY_W, KEY_UP],
	BACK: [KEY_S, KEY_DOWN],
	LEFT: [KEY_A, KEY_LEFT],
	RIGHT: [KEY_D, KEY_RIGHT],
	SPRINT: [KEY_SHIFT],
	SLOW: [KEY_X],
	STANCE: [KEY_C],
	PRONE: [KEY_Z],
	ACTION: [KEY_SPACE],
	INTERACT: [KEY_E],
	DISGUISE: [KEY_B],
	SWITCHER: [KEY_TAB],
	SENSE: [KEY_Q],
	SHOULDER: [KEY_V],
	PAUSE: [KEY_P],
	ESCAPE: [KEY_ESCAPE, KEY_F1],
}
const MOUSE: Dictionary[StringName, MouseButton] = {
	AIM: MOUSE_BUTTON_LEFT,
	ZOOM: MOUSE_BUTTON_RIGHT,
}
const PAD: Dictionary[StringName, JoyButton] = {
	ACTION: JOY_BUTTON_A,
	STANCE: JOY_BUTTON_B,
	INTERACT: JOY_BUTTON_X,
	DISGUISE: JOY_BUTTON_Y,
	SWITCHER: JOY_BUTTON_LEFT_SHOULDER,
	SENSE: JOY_BUTTON_RIGHT_SHOULDER,
	PAUSE: JOY_BUTTON_START,
	RUN_TOGGLE: JOY_BUTTON_LEFT_STICK,
	SHOULDER: JOY_BUTTON_RIGHT_STICK,
	PREVIOUS_UNIFORM: JOY_BUTTON_DPAD_UP,
	NEXT_UNIFORM: JOY_BUTTON_DPAD_DOWN,
	PREVIOUS_ITEM: JOY_BUTTON_DPAD_LEFT,
	NEXT_ITEM: JOY_BUTTON_DPAD_RIGHT,
}
const STICKS: Dictionary[StringName, Array] = {
	FORWARD: [JOY_AXIS_LEFT_Y, -1.0],
	BACK: [JOY_AXIS_LEFT_Y, 1.0],
	LEFT: [JOY_AXIS_LEFT_X, -1.0],
	RIGHT: [JOY_AXIS_LEFT_X, 1.0],
	LOOK_UP: [JOY_AXIS_RIGHT_Y, -1.0],
	LOOK_DOWN: [JOY_AXIS_RIGHT_Y, 1.0],
	LOOK_LEFT: [JOY_AXIS_RIGHT_X, -1.0],
	LOOK_RIGHT: [JOY_AXIS_RIGHT_X, 1.0],
	ZOOM: [JOY_AXIS_TRIGGER_LEFT, 1.0],
	AIM: [JOY_AXIS_TRIGGER_RIGHT, 1.0],
}


static var actions: Array[StringName] = []


static func install() -> void:
	if not actions.is_empty():
		return
	for action in KEYS:
		for key: Key in KEYS[action]:
			var event := InputEventKey.new()
			event.physical_keycode = key
			_bind(action, event)
	for action in MOUSE:
		var event := InputEventMouseButton.new()
		event.button_index = MOUSE[action]
		_bind(action, event)
	for action in PAD:
		var event := InputEventJoypadButton.new()
		event.button_index = PAD[action]
		_bind(action, event)
	for action in STICKS:
		var event := InputEventJoypadMotion.new()
		event.axis = STICKS[action][0]
		event.axis_value = STICKS[action][1]
		_bind(action, event)


static func _bind(action: StringName, event: InputEvent) -> void:
	event.device = -1
	if not InputMap.has_action(action):
		InputMap.add_action(action, DEAD_ZONE)
		actions.append(action)
	InputMap.action_add_event(action, event)


static func action_of(event: InputEvent) -> StringName:
	for action in actions:
		if event.is_action(action):
			return action
	return &""
