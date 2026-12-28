class_name SelectTool
extends EditTool

const STARTS_AFTER := 4.0

var _from := Vector2.ZERO
var _offset := Vector2.ZERO
var _holding := false
var _moving := false
var _body := false


func name() -> String:
	return "Select"


func hint() -> String:
	return "Click anything to select it, drag to move it. Drag a guard to say where they are at this moment."


func press(at: Pointer, picked: Handle) -> void:
	if not picked:
		bench.selection.clear()
		return
	bench.selection.pick(picked.subject, picked.stop)
	_from = at.screen
	_body = picked.is_body
	_holding = at.on_ground
	if _holding and not _body:
		_offset = bench.selection.spot - at.ground


func drag(at: Pointer) -> void:
	if not _holding or not at.on_ground:
		return
	if not _moving:
		if at.screen.distance_to(_from) < STARTS_AFTER:
			return
		_start()
	var target := at.ground + _offset
	_move(target.round() if at.snapped else target)


func release(_at: Pointer) -> void:
	_holding = false
	if _moving:
		_moving = false
		bench.history.finish()
		bench.selection.changed.emit()


func put_down() -> void:
	if _moving:
		bench.history.cancel()
	_holding = false
	_moving = false


func _start() -> void:
	_moving = true
	var subject := bench.selection.subject
	bench.history.begin("Move %s" % subject.id)
	if _body:
		_offset = Vector2.ZERO
		_hold_guard_here()


func _hold_guard_here() -> void:
	bench.playhead.playing = false
	var guard := bench.selection.guard
	var pose := RoundPose.new()
	guard.round.sample(bench.playhead.tick, pose)
	var tick := bench.playhead.tick - pose.lap * guard.round.lap_ticks
	var twin := Timetable.copy(guard)
	var index := Timetable.pass_through(bench.level.nav, twin, Vector2(pose.position.x, pose.position.z), tick)
	bench.history.rewrite(guard, twin.write())
	bench.selection.pick(guard, index)


func _move(target: Vector2) -> void:
	var subject := bench.selection.subject
	var guard := bench.selection.guard
	if not guard:
		var written := subject.write()
		written.x = snappedf(target.x, 0.001)
		written.z = snappedf(target.y, 0.001)
		bench.history.rewrite(subject, written)
		return
	var twin := Timetable.copy(guard)
	if bench.selection.stop == Selection.NONE:
		var shift := target - guard.at
		for stop in twin.stops:
			stop.at += shift
	else:
		twin.stops[bench.selection.stop].at = target
	bench.history.rewrite(guard, twin.write())
