class_name SelectTool
extends EditTool

const STARTS_AFTER := 4.0

var _held: Handle
var _edit: LevelEdit
var _from := Vector2.ZERO
var _offset := Vector2.ZERO
var _tick := 0


func name() -> String:
	return "Select"


func hint() -> String:
	return "Click anything to select it, drag to move it. Drag a guard to say where they are at this moment."


func press(at: Pointer, picked: Handle) -> void:
	if not picked:
		bench.selection.clear()
		return
	bench.selection.pick(picked.subject, picked.stop)
	if not at.on_ground:
		return
	_held = picked
	_from = at.screen
	_offset = Vector2.ZERO if picked.is_body else bench.selection.spot - at.ground


func drag(at: Pointer) -> void:
	if not _held or not at.on_ground:
		return
	if not _edit:
		if at.screen.distance_to(_from) < STARTS_AFTER:
			return
		_start()
	if not _edit.is_open:
		return
	var target := at.ground + _offset
	_move(target.round() if at.shifted else target)


func release(_at: Pointer) -> void:
	if _edit:
		bench.history.keep(_edit)
	_let_go()


func put_down() -> void:
	if _edit:
		bench.history.abandon(_edit)
	_let_go()


func _start() -> void:
	_edit = bench.history.begin("Move %s" % _held.subject.id)
	_edit.abandoned.connect(bench.selection.pick.bind(_held.subject, _held.stop))
	if _held.is_body:
		bench.playhead.playing = false
		_tick = (_held.subject as GuardPost).round.in_first_lap(bench.playhead.tick)


func _let_go() -> void:
	_held = null
	_edit = null


func _move(target: Vector2) -> void:
	var guard := _held.subject as GuardPost
	if not guard:
		var written := _held.subject.write()
		written.x = snappedf(target.x, 0.001)
		written.z = snappedf(target.y, 0.001)
		_edit.rewrite(_held.subject, written)
	elif _held.is_body:
		_hold_guard_at(target, guard)
	elif _held.stop == Selection.NONE:
		_edit.reschedule(guard, func(twin: GuardPost) -> void: Timetable.shift(twin, target - twin.stops[0].at))
	else:
		_edit.reschedule(guard, func(twin: GuardPost) -> void: twin.stops[_held.stop].at = target)


func _hold_guard_at(target: Vector2, guard: GuardPost) -> void:
	_edit.reschedule(guard, func(twin: GuardPost) -> void: Timetable.pass_through(bench.level.nav, twin, target, _tick))
	bench.selection.pick(guard, Timetable.stop_covering(guard, _tick))
