class_name EditHistory
extends RefCounted

signal changed
signal saved

const SETTLES_AFTER := 1.0
const COALESCE_MSEC := 900
const DEEPEST := 500

var unsaved := false
var failed := false

var _level: Level
var _done: Array[LevelEdit] = []
var _undone: Array[LevelEdit] = []
var _open: LevelEdit
var _quiet_for := 0.0


func _init(level: Level) -> void:
	_level = level


func begin(label: String) -> LevelEdit:
	_keep_open()
	_open = LevelEdit.new(_level, label)
	return _open


func keep(edit: LevelEdit) -> void:
	if not edit.is_open:
		return
	_open = null
	edit.close()
	if edit.changes.is_empty():
		return
	edit.made_at = Time.get_ticks_msec()
	_undone.clear()
	if not _joined(edit):
		_done.append(edit)
		if _done.size() > DEEPEST:
			_done.pop_front()
	_touch()


func abandon(edit: LevelEdit) -> void:
	if not edit.is_open:
		return
	_open = null
	edit.close()
	edit.take_back()
	edit.abandoned.emit()


func is_open() -> bool:
	return _open != null


func abandon_open() -> bool:
	if not _open:
		return false
	abandon(_open)
	return true


func once(label: String, placed: Placement, written: Dictionary) -> void:
	var edit := begin(label)
	edit.rewrite(placed, written)
	keep(edit)


func undo() -> String:
	if _open:
		var given_up := _open.label
		abandon_open()
		return given_up
	if _done.is_empty():
		return ""
	var edit: LevelEdit = _done.pop_back()
	edit.take_back()
	_undone.append(edit)
	_touch()
	return edit.label


func redo() -> String:
	abandon_open()
	if _undone.is_empty():
		return ""
	var edit: LevelEdit = _undone.pop_back()
	edit.repeat()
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
	_keep_open()
	if not unsaved:
		return
	failed = LevelStore.save_level(_level) != OK
	unsaved = failed
	_quiet_for = 0.0
	saved.emit()


func _keep_open() -> void:
	if _open:
		keep(_open)


func _joined(edit: LevelEdit) -> bool:
	if _done.is_empty() or edit.made_at - _done[-1].made_at > COALESCE_MSEC:
		return false
	return _done[-1].absorb(edit)


func _touch() -> void:
	unsaved = true
	_quiet_for = 0.0
	changed.emit()
