class_name EditHistory
extends RefCounted

signal changed

const SETTLES_AFTER := 1.0
const COALESCE_MSEC := 900
const DEEPEST := 500


class Change:
	var id: String
	var kind: Placement.Kind
	var order := -1
	var before: Dictionary
	var after: Dictionary


class Edit:
	var label: String
	var changes: Dictionary[String, Change] = {}
	var made_at: int


var unsaved := false
var failed := false

var _level: Level
var _done: Array[Edit] = []
var _undone: Array[Edit] = []
var _open: Edit
var _quiet_for := 0.0


func _init(level: Level) -> void:
	_level = level


func begin(label: String) -> void:
	finish()
	_open = Edit.new()
	_open.label = label


func finish() -> void:
	if not _open:
		return
	var edit := _open
	_open = null
	for id: String in edit.changes.keys():
		if edit.changes[id].before == edit.changes[id].after:
			edit.changes.erase(id)
	if edit.changes.is_empty():
		return
	edit.made_at = Time.get_ticks_msec()
	_undone.clear()
	if not _joined(edit):
		_done.append(edit)
		if _done.size() > DEEPEST:
			_done.pop_front()
	_touch()


func cancel() -> void:
	if not _open:
		return
	var edit := _open
	_open = null
	_apply(edit, true)


func rewrite(placed: Placement, written: Dictionary) -> void:
	var change := _change_of(placed)
	change.after = written
	_level.rewrite(placed, written)


func add(placed: Placement) -> void:
	var change := Change.new()
	change.id = placed.id
	change.kind = placed.kind()
	change.after = placed.write()
	_open.changes[placed.id] = change
	_level.add(placed)
	change.order = _order_of(placed)


func remove(placed: Placement) -> void:
	_change_of(placed).after = {}
	_level.remove(placed)


func once(label: String, placed: Placement, written: Dictionary) -> void:
	begin(label)
	rewrite(placed, written)
	finish()


func undo() -> String:
	cancel()
	if _done.is_empty():
		return ""
	var edit: Edit = _done.pop_back()
	_apply(edit, true)
	_undone.append(edit)
	_touch()
	return edit.label


func redo() -> String:
	cancel()
	if _undone.is_empty():
		return ""
	var edit: Edit = _undone.pop_back()
	_apply(edit, false)
	_done.append(edit)
	_touch()
	return edit.label


func step(delta: float) -> void:
	if not unsaved or _open:
		return
	_quiet_for += delta
	if _quiet_for >= SETTLES_AFTER:
		save()


func save() -> void:
	finish()
	if not unsaved:
		return
	failed = LevelStore.save_level(_level) != OK
	unsaved = failed
	_quiet_for = 0.0
	changed.emit()


func _change_of(placed: Placement) -> Change:
	if not _open.changes.has(placed.id):
		var change := Change.new()
		change.id = placed.id
		change.kind = placed.kind()
		change.before = placed.write()
		change.order = _order_of(placed)
		_open.changes[placed.id] = change
	return _open.changes[placed.id]


func _order_of(placed: Placement) -> int:
	return _level.shelf(placed.kind()).find(placed)


func _joined(edit: Edit) -> bool:
	if _done.is_empty():
		return false
	var last: Edit = _done[-1]
	if last.label != edit.label or last.changes.keys() != edit.changes.keys():
		return false
	if edit.made_at - last.made_at > COALESCE_MSEC:
		return false
	for id in edit.changes:
		if edit.changes[id].before.is_empty() or edit.changes[id].after.is_empty() or last.changes[id].before.is_empty():
			return false
		last.changes[id].after = edit.changes[id].after
	last.made_at = edit.made_at
	return true


func _apply(edit: Edit, backwards: bool) -> void:
	for id in edit.changes:
		var change := edit.changes[id]
		var target := change.before if backwards else change.after
		var placed := _level.find(id)
		if target.is_empty():
			if placed:
				_level.remove(placed)
		elif placed:
			_level.rewrite(placed, target)
		else:
			_level.add(LevelStore.blank(change.kind, target), change.order)


func _touch() -> void:
	unsaved = true
	_quiet_for = 0.0
	changed.emit()
