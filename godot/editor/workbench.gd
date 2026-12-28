class_name Workbench
extends RefCounted

signal told(what: String)
signal tool_changed
signal play_asked(from: Checkpoint)

const CLOSE_LOOK := 35.0

var level: Level
var physics := PhysicsWorld.new()
var bodies: LevelBodies
var history: EditHistory
var selection: Selection
var layers := Layers.new()
var playhead: Playhead
var onlooker := Onlooker.new()
var camera: GodCamera
var problems: Array[Problem] = []
var tool: EditTool


func _init(opened: Level) -> void:
	level = opened
	bodies = LevelBodies.new(physics, level)
	selection = Selection.new(level)
	history = EditHistory.new(level)
	playhead = Playhead.new(level.length)
	camera = GodCamera.new(level)
	level.changed.connect(_follow_prop)
	level.added.connect(_follow_prop)
	level.removed.connect(_drop_prop)
	history.changed.connect(_check)
	_check()


func say(what: String) -> void:
	told.emit(what)


func take_up_tool(index: int) -> void:
	take_up(Toolbox.make(index, self))


func take_up(next: EditTool) -> void:
	if tool:
		tool.put_down()
	tool = next
	tool_changed.emit()


func whereabouts(at: Vector2) -> String:
	var here := Whereabouts.new()
	here.at = at
	here.tick = playhead.tick
	here.id = selection.subject.id if selection.subject else ""
	here.stop = selection.stop
	return here.text(level)


func go_to(written: String) -> bool:
	var there := Whereabouts.parse(level, written)
	if not there.says_something():
		return _go_to_name(written.strip_edges().to_lower())
	if there.tick != Whereabouts.NOT_SAID:
		playhead.seek(there.tick)
	if there.id:
		var placed := level.find(there.id)
		var guard := placed as GuardPost
		selection.pick(placed, there.stop if guard and there.stop < guard.stops.size() else Selection.NONE)
	if there.at.is_finite():
		camera.frame(there.at, CLOSE_LOOK)
	elif there.id:
		camera.frame(selection.spot, CLOSE_LOOK)
	return true


func edit_guard(label: String, change: Callable) -> void:
	var edit := history.begin(label)
	edit.reschedule(selection.guard, change)
	history.keep(edit)


func edit_stop(label: String, change: Callable) -> void:
	var index := selection.stop
	edit_guard(label, func(twin: GuardPost) -> void: change.call(twin.stops[index]))


func retime_stop(label: String, change: Callable, tick: int) -> void:
	if not selection.guard or selection.stop == Selection.NONE:
		say("Select one of a guard's stops first")
		return
	var index := selection.stop
	edit_guard(label, func(twin: GuardPost) -> void: change.call(twin, index, tick, true))


func rewrite(label: String, changes: Dictionary) -> void:
	var written := selection.subject.write()
	written.merge(changes, true)
	history.once(label, selection.subject, written)


func arrive_now() -> void:
	retime_stop("Arrive now", Timetable.arrive, playhead.tick)


func leave_now() -> void:
	retime_stop("Leave now", Timetable.leave, playhead.tick)


func turn_selected(by: float) -> void:
	var guard := selection.guard
	if guard:
		if selection.stop == Selection.NONE:
			return
		var stop := guard.stops[selection.stop]
		var from := stop.faces
		if is_nan(from):
			var pose := RoundPose.new()
			guard.round.sample(stop.arrives, pose)
			from = pose.facing
		edit_stop("Turn", func(turned: Stop) -> void: turned.faces = wrapf(from + by, -PI, PI))
	elif selection.subject is Prop or selection.subject is Checkpoint:
		var yaw: float = selection.subject.write().yaw
		rewrite("Turn", {yaw = wrapf(yaw + by, -PI, PI)})


func step_to_key(way: int) -> void:
	var guard := selection.guard
	if not guard:
		return
	var best := -1
	for tick in Timetable.key_ticks(guard):
		var ahead := (tick - playhead.tick) * way
		if ahead > 0 and (best < 0 or ahead < absi(best - playhead.tick)):
			best = tick
	if best >= 0:
		playhead.playing = false
		playhead.seek(best)


func remove_selected() -> void:
	var guard := selection.guard
	if guard and selection.stop != Selection.NONE and guard.stops.size() > 1:
		var gone := selection.stop
		edit_guard("Remove stop", func(twin: GuardPost) -> void: twin.stops.remove_at(gone))
		selection.pick(guard, mini(gone, guard.stops.size() - 1))
		return
	var subject := selection.subject
	if not subject:
		return
	if subject.id == Checkpoint.START or subject.id == Place.GOAL:
		say("Every level needs its start and its goal")
		return
	var edit := history.begin("Remove %s" % subject.id)
	edit.remove(subject)
	history.keep(edit)
	say("Removed %s" % subject.title())


func duplicate_selected(at: Vector2) -> void:
	var subject := selection.subject
	if not subject:
		return
	var written := subject.write()
	var twin := LevelStore.blank(subject.kind(), written)
	twin.id = level.unused_id(subject)
	var target := at if at.is_finite() else subject.at + Vector2.ONE * 2.0
	twin.move_to(target)
	var guard := twin as GuardPost
	if guard:
		guard.name = "Guard %s" % guard.id.get_slice("-", 1)
		Timetable.shift(guard, target - subject.at)
	add("Duplicate %s" % subject.id, twin)


func look_at_selected() -> void:
	if selection.subject:
		camera.frame(selection.spot, 25.0)


func save() -> void:
	history.save()
	say("Saved. The editor also saves by itself.")


func add(label: String, placed: Placement) -> void:
	var edit := history.begin(label)
	edit.add(placed)
	history.keep(edit)
	selection.pick(placed)


func undo() -> void:
	_report("Undid", history.undo())


func redo() -> void:
	_report("Redid", history.redo())


func checkpoint_here(at: Vector2) -> Checkpoint:
	var made := Checkpoint.new()
	made.id = level.unused_id(made)
	made.name = "%s, %s" % [level.place_near(at).name, LevelClock.text(playhead.tick).get_slice("+", 0)]
	made.move_to(at)
	made.tick = playhead.tick
	made.yaw = camera.heading
	made.stance = Stance.Kind.CROUCH
	made.uniform = level.spawn.uniform
	made.carrying = level.spawn.carrying.duplicate()
	return made


func play_from_selected() -> void:
	var chosen := selection.subject as Checkpoint
	play_asked.emit(chosen if chosen else level.spawn)


func _go_to_name(wanted: String) -> bool:
	if wanted.is_empty():
		return false
	for shelf: Array in [level.guards, level.checkpoints, level.places]:
		for placed: Placement in shelf:
			if wanted in placed.title().to_lower():
				selection.pick(placed)
				camera.frame(placed.at, CLOSE_LOOK)
				return true
	return false


func _report(done: String, label: String) -> void:
	say("%s: %s" % [done, label] if label else "Nothing left to %s" % ("undo" if done == "Undid" else "redo"))


func _check() -> void:
	problems = Problem.all_in(level)


func _follow_prop(placed: Placement) -> void:
	var prop := placed as Prop
	if prop:
		bodies.put(prop)


func _drop_prop(placed: Placement) -> void:
	var prop := placed as Prop
	if prop:
		bodies.take(prop)
