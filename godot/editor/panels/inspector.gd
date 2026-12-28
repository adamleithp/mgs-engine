class_name Inspector
extends PanelContainer

const WIDTH := 290.0
const STANCES: Array[String] = ["Standing", "Crouched", "Prone"]
const AXES: Array[String] = ["Width", "Height", "Depth"]
const ENDINGS: Array[String] = ["Stays there", "Leaves the level", "Walks round again"]

var _bench: Workbench
var _fields := FieldList.new()
var _stale := true
var _reselected := false


func _init(bench: Workbench) -> void:
	_bench = bench
	custom_minimum_size.x = WIDTH
	var scroll := ScrollContainer.new()
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	_fields.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.add_child(_fields)
	add_child(scroll)
	bench.selection.changed.connect(_reselect)
	bench.history.changed.connect(_refresh)


func _process(_delta: float) -> void:
	if _stale and (_reselected or not _is_busy()):
		_show()


func _refresh() -> void:
	_stale = true


func _reselect() -> void:
	_reselected = true
	_refresh()


func _is_busy() -> bool:
	var typing := get_viewport().gui_get_focus_owner()
	var holding := Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT) and not _bench.history.is_open()
	return holding or (typing != null and is_ancestor_of(typing))


func _show() -> void:
	_stale = false
	_reselected = false
	_fields.clear()
	var subject := _bench.selection.subject
	if not subject:
		_show_level()
		return
	_fields.heading(subject.title())
	_fields.note("%s, %s" % [GridRef.text(_bench.level, _bench.selection.spot), subject.id], Look.STRAW)
	match subject.kind():
		Placement.Kind.GUARD:
			_show_guard(subject as GuardPost)
		Placement.Kind.CHECKPOINT:
			_show_checkpoint(subject as Checkpoint)
		Placement.Kind.PLACE:
			_show_place(subject as Place)
		Placement.Kind.PROP:
			_show_prop(subject as Prop)
		Placement.Kind.PLANT:
			_fields.number("Size", (subject as Plant).size, 0.3, 3.0, 0.05, "x", _set_value.bind("size"))
	_fields.rule()
	_fields.buttons([
		Look.button("Duplicate", Shortcuts.command_name + " D", func() -> void: _bench.duplicate_selected(Vector2.INF)),
		Look.button("Remove", "Delete", _bench.remove_selected),
	])


func _show_level() -> void:
	_fields.heading(_bench.level.name)
	_fields.note("%s. %d guards, %d checkpoints, %d things in the world." % [
		_bench.level.code, _bench.level.guards.size(), _bench.level.checkpoints.size(), _bench.level.props.size() + _bench.level.plants.size()
	])
	if _bench.problems.is_empty():
		_fields.note("Every walk can be walked.")
		return
	_fields.note("To fix", Look.ALARM)
	for problem in _bench.problems:
		var link := Look.button(problem.text, "Go there", _go_to_problem.bind(problem))
		link.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		link.alignment = HORIZONTAL_ALIGNMENT_LEFT
		_fields.add_child(link)


func _go_to_problem(problem: Problem) -> void:
	_bench.selection.pick(problem.guard, problem.stop)
	_bench.playhead.seek(problem.tick)
	_bench.camera.frame(problem.guard.stops[problem.stop].at, Workbench.CLOSE_LOOK)


func _show_guard(guard: GuardPost) -> void:
	_fields.text("Name", guard.name, _set_value.bind("name"))
	_fields.choice("At the end", ENDINGS, guard.ending, func(index: int) -> void:
		_bench.edit_guard("Change ending", func(twin: GuardPost) -> void: Timetable.end_with(_bench.level.nav, twin, index as GuardPost.Ending)))
	if guard.ending == GuardPost.Ending.REPEAT:
		_fields.note("One round takes %.1f s and %.0f m." % [guard.round.lap_ticks * LevelClock.TICK, guard.round.lap_length])
	_fields.rule()
	if _bench.selection.stop == Selection.NONE:
		_fields.note("Appears at %s. Click a numbered stop to change it, or drag the guard to say where they are right now." % LevelClock.text(guard.round.first_tick()))
		return
	_show_stop(guard, _bench.selection.stop)


func _show_stop(guard: GuardPost, index: int) -> void:
	var stop := guard.stops[index]
	_fields.heading("Stop %d of %d" % [index + 1, guard.stops.size()], GuardColours.of(_bench.level, guard))
	_fields.text("Arrives", LevelClock.text(stop.arrives), func(written: String) -> void: _type_tick(written, Timetable.arrive))
	_fields.text("Leaves", LevelClock.text(stop.leaves), func(written: String) -> void: _type_tick(written, Timetable.leave))
	_fields.number("Waits", stop.holds * LevelClock.TICK, 0.0, 600.0, 0.1, "s", func(wanted: float) -> void:
		_bench.edit_guard("Change wait", func(twin: GuardPost) -> void:
			Timetable.leave(twin, index, twin.stops[index].arrives + LevelClock.ticks(wanted), true)))
	_fields.buttons([
		Look.button("Arrive now", "K: arrive at the playhead", _bench.arrive_now),
		Look.button("Leave now", "L: leave at the playhead", _bench.leave_now),
	])
	var facing := "Faces the way they came" if is_nan(stop.faces) else "Faces %d°" % roundi(rad_to_deg(stop.faces))
	_fields.note("%s. R and Shift R turn them." % facing)
	_fields.buttons([
		Look.button("Face the camera's way", "Look where you are looking", func() -> void: _face(_bench.camera.heading)),
		Look.button("Don't turn", "Keep facing the way they came", func() -> void: _face(NAN)),
		Look.toggle("Looks around", "Sweeps the head while waiting", stop.sweeps, _sweep),
	])
	if index < guard.round.legs.size():
		_show_leg(guard, index)


func _show_leg(guard: GuardPost, index: int) -> void:
	var leg := guard.round.legs[index]
	_fields.rule()
	var colour := RouteRibbon.pace_colour(leg, Look.DIM)
	_fields.note("Then walks %.1f m in %.1f s, at %.2f m/s." % [leg.length, leg.ticks * LevelClock.TICK, leg.pace], colour)
	_fields.buttons([
		Look.button("Walk", "%s m/s, later stops shift" % Timetable.STROLL, _pace.bind(Timetable.STROLL)),
		Look.button("Jog", "%s m/s, later stops shift" % Timetable.BRISK, _pace.bind(Timetable.BRISK)),
		Look.button("Run", "%s m/s, later stops shift" % Timetable.RUN, _pace.bind(Timetable.RUN)),
	])


func _show_checkpoint(checkpoint: Checkpoint) -> void:
	_fields.text("Name", checkpoint.name, _set_value.bind("name"))
	_fields.text("Time", LevelClock.text(checkpoint.tick), func(written: String) -> void:
		var tick := LevelClock.parse(written)
		if tick >= 0:
			_bench.rewrite("Change time", {tick = tick}))
	_fields.buttons([
		Look.button("Use this moment", "Start at the playhead", func() -> void: _bench.rewrite("Change time", {tick = _bench.playhead.tick})),
		Look.button("See this moment", "Move the playhead here", func() -> void: _bench.playhead.seek(checkpoint.tick)),
	])
	_fields.choice("Stance", STANCES, checkpoint.stance, func(index: int) -> void: _bench.rewrite("Change stance", {stance = index}))
	_fields.choice("Uniform", Uniforms.NAMES, Uniforms.id_of(checkpoint.uniform), func(index: int) -> void:
		_bench.rewrite("Change uniform", {uniform = Uniforms.key(index as Uniforms.Id)}))
	for kind: Items.Kind in Items.Kind.values():
		var carried: int = checkpoint.carrying.get(Items.key(kind), 0)
		_fields.number(Items.NAMES[kind] + "s", carried, 0, Items.CARRY_LIMIT, 1, "", _carry.bind(checkpoint, Items.key(kind)))
	_fields.buttons([
		Look.button("Play from here", "P", _bench.play_from_selected),
		Look.button("Face the camera's way", "Look where you are looking", func() -> void: _bench.rewrite("Turn", {yaw = _bench.camera.heading})),
	])


func _show_place(place: Place) -> void:
	_fields.text("Name", place.name, _set_value.bind("name"))
	_fields.number("Reach", place.radius, 0.5, 60.0, 0.5, "m", _set_value.bind("radius"))


func _show_prop(prop: Prop) -> void:
	_fields.number("Turned", rad_to_deg(prop.yaw), -360.0, 360.0, 1.0, "°", func(wanted: float) -> void: _bench.rewrite("Turn", {yaw = deg_to_rad(wanted)}))
	_fields.number("Raised", prop.rise, -10.0, 30.0, 0.05, "m", _set_value.bind("rise"))
	for axis in 3:
		_fields.number(AXES[axis], prop.size[axis], 0.05, 80.0, 0.05, "m", _resize.bind(prop, axis))


func _resize(wanted: float, prop: Prop, axis: int) -> void:
	var size := prop.resized(axis, wanted)
	_bench.rewrite("Resize", {size = [size.x, size.y, size.z], rise = prop.rise + (size.y - prop.size.y) * 0.5})


func _carry(wanted: float, checkpoint: Checkpoint, item: String) -> void:
	var carrying := checkpoint.carrying.duplicate()
	carrying[item] = int(wanted)
	_bench.rewrite("Change what is carried", {carrying = carrying})


func _set_value(value: Variant, key: String) -> void:
	_bench.rewrite("Change %s" % key, {key: value})


func _type_tick(written: String, change: Callable) -> void:
	var tick := LevelClock.parse(written)
	if tick < 0:
		_bench.say("Times look like 01:23+15")
		_refresh()
		return
	_bench.retime_stop("Retime", change, tick)


func _face(yaw: float) -> void:
	_bench.edit_stop("Turn", func(stop: Stop) -> void: stop.faces = yaw)


func _sweep(on: bool) -> void:
	_bench.edit_stop("Change looking", func(stop: Stop) -> void: stop.sweeps = on)


func _pace(speed: float) -> void:
	var index := _bench.selection.stop
	_bench.edit_guard("Change pace", func(twin: GuardPost) -> void: Timetable.pace_leg(_bench.level.nav, twin, index, speed))
