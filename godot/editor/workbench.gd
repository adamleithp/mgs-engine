class_name Workbench
extends RefCounted

signal told(what: String)
signal tool_changed
signal play_asked(from: Checkpoint)

var level: Level
var physics := PhysicsWorld.new()
var bodies: LevelBodies
var history: EditHistory
var selection := Selection.new()
var layers := Layers.new()
var playhead: Playhead
var onlooker := Onlooker.new()
var camera: GodCamera
var problems: Array[Problem] = []
var tool: EditTool


func _init(opened: Level) -> void:
	level = opened
	bodies = LevelBodies.new(physics, level)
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
	var parts := PackedStringArray([GridRef.text(level, at), "@" + LevelClock.text(playhead.tick)])
	if selection.subject:
		parts.append(selection.subject.id)
	if selection.stop != Selection.NONE:
		parts.append("stop %d" % (selection.stop + 1))
	var near := level.place_near(at)
	if near:
		parts.append("(%s)" % near.name)
	return " ".join(parts)


func go_to(written: String) -> bool:
	var found := false
	for word in written.replace(",", " ").split(" ", false):
		var tick := LevelClock.parse(word.trim_prefix("@"))
		var at := GridRef.parse(level.half_size, word)
		var placed := level.find(word.to_lower())
		if tick >= 0:
			playhead.seek(tick)
			found = true
		elif placed:
			selection.pick(placed)
			camera.frame(placed.at, 35.0)
			found = true
		elif at.is_finite():
			camera.frame(at, 35.0)
			found = true
	return found or _go_to_name(written.strip_edges().to_lower())


func edit_guard(label: String, change: Callable) -> void:
	var twin := Timetable.copy(selection.guard)
	change.call(twin)
	history.once(label, selection.guard, twin.write())


func edit_stop(label: String, change: Callable) -> void:
	var index := selection.stop
	edit_guard(label, func(twin: GuardPost) -> void: change.call(twin.stops[index]))


func retime_stop(label: String, change: Callable, tick: int) -> void:
	if not selection.guard or selection.stop == Selection.NONE:
		say("Select one of a guard's stops first")
		return
	var index := selection.stop
	edit_guard(label, func(twin: GuardPost) -> void: change.call(twin, index, tick, true))


func edit(label: String, changes: Dictionary) -> void:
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
		edit("Turn", {yaw = wrapf(yaw + by, -PI, PI)})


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
		edit_guard("Remove stop", func(twin: GuardPost) -> void: Timetable.remove_stop(twin, gone))
		selection.pick(guard, mini(gone, guard.stops.size() - 1))
		return
	var subject := selection.subject
	if not subject:
		return
	if subject.id == Checkpoint.START or subject.id == Place.GOAL:
		say("Every level needs its start and its goal")
		return
	history.begin("Remove %s" % subject.id)
	history.remove(subject)
	history.finish()
	selection.clear()
	say("Removed %s" % subject.title())


func duplicate_selected(at: Vector2) -> void:
	var subject := selection.subject
	if not subject:
		return
	var written := subject.write()
	var twin := LevelStore.blank(subject.kind(), written)
	twin.id = level.unused_id(subject)
	var shift := (at if at.is_finite() else subject.at + Vector2.ONE * 2.0) - subject.at
	twin.move_to(subject.at + shift)
	var guard := twin as GuardPost
	if guard:
		guard.name = "Guard %s" % guard.id.get_slice("-", 1)
		for stop in guard.stops:
			stop.at += shift
	add("Duplicate %s" % subject.id, twin)


func look_at_selected() -> void:
	if selection.subject:
		camera.frame(selection.spot, 25.0)


func save() -> void:
	history.save()
	say("Saved. The editor also saves by itself.")


func add(label: String, placed: Placement) -> void:
	history.begin(label)
	history.add(placed)
	history.finish()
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
				camera.frame(placed.at, 35.0)
				return true
	return false


func _report(done: String, label: String) -> void:
	selection.settle(level)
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
