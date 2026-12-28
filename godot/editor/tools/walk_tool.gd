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
	var twin := Timetable.copy(guard)
	var index := Timetable.append_stop(bench.level.nav, twin, at.ground, _speed(at))
	bench.history.once("Walk %s on" % guard.id, guard, twin.write())
	bench.playhead.playing = false
	bench.playhead.seek(twin.stops[index].arrives)
	bench.selection.pick(guard, index)
	_path.clear()


func hover(at: Pointer) -> void:
	_path.clear()
	_caption = ""
	var guard := bench.selection.guard
	if not guard or not at.on_ground:
		return
	var last := guard.stops[-1]
	_path = bench.level.nav.path(last.at, at.ground)
	if _path.is_empty():
		_caption = "No way to walk there"
		return
	var length := 0.0
	for i in range(1, _path.size()):
		length += _path[i].distance_to(_path[i - 1])
	var seconds := length / _speed(at)
	_caption = "%.0f m, %.1f s, there at %s" % [length, seconds, LevelClock.text(last.leaves + LevelClock.ticks(seconds))]


func put_down() -> void:
	_path.clear()
	_caption = ""


func preview() -> PackedVector2Array:
	return _path


func caption() -> String:
	return _caption


func _speed(at: Pointer) -> float:
	return Timetable.BRISK if at.shifted else Timetable.STROLL
