class_name LevelEdit
extends RefCounted

signal abandoned


class Change:
	var id: String
	var kind: Placement.Kind
	var order := -1
	var before: Dictionary
	var after: Dictionary


var label: String
var changes: Dictionary[String, Change] = {}
var made_at := 0
var is_open := true

var _level: Level


func _init(level: Level, what: String) -> void:
	_level = level
	label = what


func rewrite(placed: Placement, written: Dictionary) -> void:
	if not is_open:
		return
	_change_of(placed).after = written
	_level.rewrite(placed, written)


func reschedule(guard: GuardPost, change: Callable) -> void:
	if not is_open:
		return
	var twin := GuardPost.new()
	twin.read(_change_of(guard).before)
	change.call(twin)
	rewrite(guard, twin.write())


func add(placed: Placement) -> void:
	if not is_open:
		return
	var change := Change.new()
	change.id = placed.id
	change.kind = placed.kind()
	change.after = placed.write()
	changes[placed.id] = change
	_level.add(placed)
	change.order = _order_of(placed)


func remove(placed: Placement) -> void:
	if not is_open:
		return
	_change_of(placed).after = {}
	_level.remove(placed)


func close() -> void:
	is_open = false
	for id: String in changes.keys():
		if changes[id].before == changes[id].after:
			changes.erase(id)


func take_back() -> void:
	for id in changes:
		_put(changes[id], changes[id].before)


func repeat() -> void:
	for id in changes:
		_put(changes[id], changes[id].after)


func absorb(next: LevelEdit) -> bool:
	if label != next.label or changes.keys() != next.changes.keys():
		return false
	for id in changes:
		if changes[id].before.is_empty() or next.changes[id].before.is_empty() or next.changes[id].after.is_empty():
			return false
	for id in changes:
		changes[id].after = next.changes[id].after
	made_at = next.made_at
	return true


func _change_of(placed: Placement) -> Change:
	if not changes.has(placed.id):
		var change := Change.new()
		change.id = placed.id
		change.kind = placed.kind()
		change.before = placed.write()
		change.order = _order_of(placed)
		changes[placed.id] = change
	return changes[placed.id]


func _order_of(placed: Placement) -> int:
	return _level.shelf(placed.kind()).find(placed)


func _put(change: Change, target: Dictionary) -> void:
	var placed := _level.find(change.id)
	if target.is_empty():
		if placed:
			_level.remove(placed)
	elif placed:
		_level.rewrite(placed, target)
	else:
		_level.add(LevelStore.blank(change.kind, target), change.order)
