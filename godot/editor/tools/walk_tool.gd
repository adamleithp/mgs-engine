class_name WalkTool
extends EditTool

var _path := PackedVector2Array()
var _caption := ""


func name() -> String:
	return "Walk"


func hint() -> String:
	if not bench.selection.guard:
		return "Click a guard, then click where they walk next."
	return "Click where %s walks next. Hold Shift to make them jog. Esc when done." % bench.selection.guard.name


func press(at: Pointer, picked: Handle) -> void:
	var guard := bench.selection.guard
	if picked and picked.subject is GuardPost and picked.subject != guard:
		bench.selection.pick(picked.subject)
		return
	if not guard or not at.on_ground:
		return
	bench.edit_guard("Walk %s on" % guard.id, func(twin: GuardPost) -> void:
		Timetable.append_stop(bench.level.nav, twin, at.ground, _speed(at)))
	bench.playhead.playing = false
	bench.playhead.seek(guard.stops[-1].arrives)
	bench.selection.pick(guard, guard.stops.size() - 1)
	_path = PackedVector2Array()


func hover(at: Pointer) -> void:
	_path = PackedVector2Array()
	_caption = ""
	var guard := bench.selection.guard
	if not guard or not at.on_ground:
		return
	var leg := Timetable.next_leg(bench.level.nav, guard, at.ground, _speed(at))
	if not leg.reachable:
		_caption = "No way to walk there"
		return
	_path = leg.points
	_caption = "%.0f m, %.1f s, there at %s" % [leg.length, leg.ticks * LevelClock.TICK, LevelClock.text(leg.ends)]


func put_down() -> void:
	_path = PackedVector2Array()
	_caption = ""


func preview() -> PackedVector2Array:
	return _path


func caption() -> String:
	return _caption


func _speed(at: Pointer) -> float:
	return Timetable.BRISK if at.shifted else Timetable.STROLL
