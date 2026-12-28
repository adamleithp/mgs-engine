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


func pick(placed: Placement, at_stop := NONE) -> void:
	if placed == subject and at_stop == stop:
		return
	subject = placed
	stop = at_stop
	changed.emit()


func clear() -> void:
	pick(null)


func settle(level: Level) -> void:
	if subject and level.find(subject.id) != subject:
		subject = level.find(subject.id)
	if not guard or stop >= guard.stops.size():
		stop = NONE
	changed.emit()
