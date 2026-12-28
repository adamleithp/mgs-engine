class_name Shortcuts
extends RefCounted


class Section:
	var title: String
	var lines: Array[Line] = []


class Line:
	var keys: String
	var what: String


static var command: int = KEY_MASK_META if OS.has_feature("macos") else KEY_MASK_CTRL
static var command_name: String = "Cmd" if OS.has_feature("macos") else "Ctrl"

var sections: Array[Section] = []

var _once: Dictionary[int, Callable] = {}
var _repeated: Dictionary[int, Callable] = {}


func section(title: String) -> void:
	var made := Section.new()
	made.title = title
	sections.append(made)


func once(keys: String, what: String, does: Dictionary[int, Callable]) -> void:
	explain(keys, what)
	_once.merge(does)


func repeated(keys: String, what: String, does: Dictionary[int, Callable]) -> void:
	explain(keys, what)
	_repeated.merge(does)


func explain(keys: String, what: String) -> void:
	var line := Line.new()
	line.keys = keys
	line.what = what
	sections[-1].lines.append(line)


func press(event: InputEventKey) -> bool:
	var keys := int(event.get_keycode_with_modifiers() if event.is_command_or_control_pressed() else event.get_physical_keycode_with_modifiers())
	if _repeated.has(keys):
		_repeated[keys].call()
		return true
	if not _once.has(keys):
		return false
	if not event.echo:
		_once[keys].call()
	return true
