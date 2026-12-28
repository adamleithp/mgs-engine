class_name Selection
extends RefCounted

signal changed

const NONE := -1

var subject: Placement
var stop := NONE

var guard: GuardPost:
	get:
		return subject as GuardPost
var spot: Vector2:
	get:
		if guard and stop != NONE:
			return guard.stops[stop].at
		return subject.at if subject else Vector2.INF


func _init(level: Level) -> void:
	level.changed.connect(_on_changed)
	level.removed.connect(_on_removed)


func pick(placed: Placement, at_stop := NONE) -> void:
	if placed == subject and at_stop == stop:
		return
	subject = placed
	stop = at_stop
	changed.emit()


func clear() -> void:
	pick(null)


func _on_changed(placed: Placement) -> void:
	if placed == subject and guard and stop >= guard.stops.size():
		pick(subject)


func _on_removed(placed: Placement) -> void:
	if placed == subject:
		clear()
