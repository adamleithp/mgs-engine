class_name WorldOverlay
extends Node3D

const SURVEY_USEC := 2000
const FAINT := 0.45
const PREVIEW_DASH := 0.9

var poses: Dictionary[String, RoundPose] = {}
var watch: WatchMap


class Shown:
	var figure: Character
	var fan: SightFan
	var route: RouteRibbon
	var traced: Round


var _bench: Workbench
var _view: LevelView
var _ground: GroundOverlay
var _guards: Dictionary[String, Shown] = {}
var _frame := SelectionFrame.new()
var _preview := Ribbon.new(2.4, PREVIEW_DASH)
var _trail := Ribbon.new(2.0)
var _survey_from := 0
var _posed_at := 0.0
var _ahead := RoundPose.new()


func _init(bench: Workbench, view: LevelView) -> void:
	_bench = bench
	_view = view
	_ground = GroundOverlay.new(bench.level)
	watch = WatchMap.new(bench.level, bench.physics, bench.onlooker)
	for part: Node3D in [_ground, _frame, _preview, _trail]:
		add_child(part)
	_draw_all_guards()
	bench.level.added.connect(_on_changed)
	bench.level.changed.connect(_on_changed)
	bench.level.removed.connect(_on_removed)
	bench.onlooker.changed.connect(_resurvey)
	bench.selection.changed.connect(_surround)
	bench.layers.changed.connect(_apply_layers)


func step() -> void:
	_trace_routes()
	_pose_guards()
	if _bench.layers.shows(Layers.Kind.SIGHT):
		_survey()
	if _bench.layers.shows(Layers.Kind.WATCHED):
		watch.step()


func hover(at: Vector2) -> void:
	_ground.hover(at)


func watched_share(at: Vector2) -> float:
	return watch.share_at(at) if _bench.layers.shows(Layers.Kind.WATCHED) and at.is_finite() else -1.0


func show_preview(path: PackedVector2Array) -> void:
	_preview.start()
	var along := 0.0
	for i in range(1, path.size()):
		var steps := maxi(1, ceili(path[i].distance_to(path[i - 1]) / RouteRibbon.STEP))
		for step_index in steps:
			var from := _bench.level.standing_at(path[i - 1].lerp(path[i], float(step_index) / steps))
			var to := _bench.level.standing_at(path[i - 1].lerp(path[i], float(step_index + 1) / steps))
			_preview.segment(from, to, along, Look.INK)
			along += from.distance_to(to)
	_preview.finish()


func show_trail(trail: RunTrail) -> void:
	trail.draw_on(_trail)


func _apply_layers() -> void:
	_ground.show_grid(_bench.layers.shows(Layers.Kind.GRID))
	_ground.show_watch(_bench.layers.shows(Layers.Kind.WATCHED), watch.texture)
	for shown: Shown in _guards.values():
		shown.route.visible = _bench.layers.shows(Layers.Kind.ROUTES)
		shown.fan.visible = _bench.layers.shows(Layers.Kind.SIGHT)
		shown.fan.forget()


func _pose_guards() -> void:
	var tick := _bench.playhead.tick
	var part := _bench.playhead.part
	var since := (tick + part - _posed_at) * LevelClock.TICK
	_posed_at = tick + part
	for guard in _bench.level.guards:
		var pose := poses[guard.id]
		guard.round.sample(tick, pose)
		if part > 0.0 and pose.on_duty:
			guard.round.sample(tick + 1, _ahead)
			pose.position = pose.position.lerp(_ahead.position, part)
			pose.facing = lerp_angle(pose.facing, _ahead.facing, part)
			pose.strides = lerpf(pose.strides, _ahead.strides, part)
			pose.look = lerpf(pose.look, _ahead.look, part)
		var shown := _guards[guard.id]
		shown.figure.show_pose(pose, since)
		shown.route.fade(0.95 if _bench.selection.guard == guard or not _bench.selection.guard else FAINT)


func _survey() -> void:
	var guards := _bench.level.guards
	var chosen := _bench.selection.guard
	for guard in guards:
		_guards[guard.id].fan.look_from(poses[guard.id], 1.0 if guard == chosen else FAINT if chosen else 0.85)
	if chosen:
		_guards[chosen.id].fan.survey()
	var until := Time.get_ticks_usec() + SURVEY_USEC
	for i in guards.size():
		_survey_from = (_survey_from + 1) % guards.size()
		if _guards[guards[_survey_from].id].fan.survey() and Time.get_ticks_usec() > until:
			return


func _resurvey() -> void:
	watch.forget_ground()
	for id in _guards:
		_guards[id].fan.forget()


func _trace_routes() -> void:
	for guard in _bench.level.guards:
		var shown := _guards[guard.id]
		if shown.traced != guard.round:
			shown.traced = guard.round
			shown.route.trace(_bench.level, guard, GuardColours.of(_bench.level, guard))
			watch.restart()


func _draw_guard(guard: GuardPost) -> void:
	var colour := GuardColours.of(_bench.level, guard)
	var shown := Shown.new()
	shown.figure = Character.guard()
	shown.fan = SightFan.new(_view.ground, _bench.physics, _bench.onlooker, colour)
	shown.route = RouteRibbon.new()
	for part: Node3D in [shown.figure, shown.fan, shown.route]:
		add_child(part)
	_guards[guard.id] = shown
	poses[guard.id] = RoundPose.new()
	guard.round.sample(_bench.playhead.tick, poses[guard.id])


func _draw_all_guards() -> void:
	for shown: Shown in _guards.values():
		for part: Node3D in [shown.figure, shown.fan, shown.route]:
			part.queue_free()
	_guards.clear()
	poses.clear()
	for guard in _bench.level.guards:
		_draw_guard(guard)
	_apply_layers()


func _on_changed(placed: Placement) -> void:
	if placed is GuardPost and not _guards.has(placed.id):
		_draw_all_guards()
	elif placed is Prop:
		_resurvey()
	_surround()


func _on_removed(placed: Placement) -> void:
	if _guards.has(placed.id):
		_draw_all_guards()
		watch.restart()
	elif placed is Prop:
		_resurvey()
	_surround()


func _surround() -> void:
	_frame.surround(_bench.level, _bench.selection.subject)
