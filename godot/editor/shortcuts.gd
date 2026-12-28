class_name Shortcuts
extends RefCounted


class Action:
	var run: Callable
	var repeats: bool


static var command: int = KEY_MASK_META if OS.has_feature("macos") else KEY_MASK_CTRL

var _actions: Dictionary[int, Action] = {}


func on(keys: int, run: Callable, repeats := false) -> void:
	var action := Action.new()
	action.run = run
	action.repeats = repeats
	_actions[keys] = action


func press(event: InputEventKey) -> bool:
	var keys := event.get_keycode_with_modifiers() if event.is_command_or_control_pressed() else event.get_physical_keycode_with_modifiers()
	var action: Action = _actions.get(int(keys))
	if not action:
		return false
	if action.repeats or not event.echo:
		action.run.call()
	return true
