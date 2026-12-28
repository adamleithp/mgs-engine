class_name WorldEditor
extends Node3D

signal play_asked(from: Checkpoint)

const TIMELINE_HEIGHT := 168.0
const TURN_BY := PI / 12.0
const PICK_REACH := 400.0
const PROP_SKIN := 0.12

var bench: Workbench

var _view: LevelView
var _overlay: WorldOverlay
var _marks: MarkLayer
var _pointer := Pointer.new()
var _top: TopBar
var _status: StatusBar
var _timeline: Timeline
var _help := HelpSheet.new()
var _finder := LineEdit.new()
var _trail := RunTrail.new()
var _panels: Control
var _turning := false
var _sliding := false
var _pressing := false


func _init(level: Level, view: LevelView) -> void:
	bench = Workbench.new(level)
	bench.take_up(SelectTool.new(bench))
	_view = view
	_overlay = WorldOverlay.new(bench, view)
	add_child(bench.camera)
	add_child(_overlay)
	_build_panels()
	bench.playhead.moved.connect(_on_time)
	bench.tool_changed.connect(_on_tool)
	bench.play_asked.connect(func(from: Checkpoint) -> void: play_asked.emit(from))


func _ready() -> void:
	bench.camera.make_current()
	_view.environment.fog_enabled = false
	_apply_layers()


func _exit_tree() -> void:
	bench.history.finish()
	bench.history.save()
	bench.tool = null


func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT or what == NOTIFICATION_WM_CLOSE_REQUEST:
		bench.history.save()


func hold(shown: bool) -> void:
	visible = shown
	_panels.visible = shown
	set_process(shown)
	set_process_unhandled_input(shown)
	_view.environment.fog_enabled = not shown
	if shown:
		bench.camera.make_current()
		_apply_layers()
	else:
		bench.playhead.playing = false
		bench.history.finish()
		bench.history.save()
		_view.show_grass(true)
		_view.show_leaves(true)


func show_run(trail: RunTrail) -> void:
	if trail.is_empty():
		return
	_trail = trail
	_overlay.show_trail(trail)
	bench.playhead.seek(trail.ends() - 1)
	bench.say("Your run is drawn in white. Scrub back through it.")


func _process(delta: float) -> void:
	var keys := _camera_keys()
	bench.playhead.step(delta)
	bench.history.step(delta)
	bench.camera.step(delta, Vector2(keys.x, keys.y), keys.z, Input.is_key_pressed(KEY_SHIFT))
	_view.look_from(bench.camera.global_position)
	_overlay.step()
	_marks.play_spot = _trail.at_tick(bench.playhead.tick)
	_marks.queue_redraw()


func _camera_keys() -> Vector3:
	if get_viewport().gui_get_focus_owner() or Input.is_key_pressed(KEY_META) or Input.is_key_pressed(KEY_CTRL):
		return Vector3.ZERO
	return Vector3(
		float(Input.is_physical_key_pressed(KEY_D)) - float(Input.is_physical_key_pressed(KEY_A)),
		float(Input.is_physical_key_pressed(KEY_S)) - float(Input.is_physical_key_pressed(KEY_W)),
		float(Input.is_physical_key_pressed(KEY_Q)) - float(Input.is_physical_key_pressed(KEY_E))
	)


func _unhandled_input(event: InputEvent) -> void:
	var button := event as InputEventMouseButton
	var motion := event as InputEventMouseMotion
	var swipe := event as InputEventPanGesture
	var pinch := event as InputEventMagnifyGesture
	var key := event as InputEventKey
	if button:
		_on_button(button)
	elif motion:
		_on_motion(motion)
	elif swipe:
		if swipe.alt_pressed:
			bench.camera.turn(swipe.delta * 8.0)
		else:
			bench.camera.swipe(swipe.delta)
	elif pinch:
		bench.camera.zoom((1.0 - pinch.factor) * 9.0, bench.camera.ground_under(pinch.position))
	elif key and key.pressed:
		if _on_key(key):
			get_viewport().set_input_as_handled()


func _on_button(event: InputEventMouseButton) -> void:
	_point(event.position, event.shift_pressed)
	match event.button_index:
		MOUSE_BUTTON_WHEEL_UP:
			bench.camera.zoom(-event.factor, _world_pointer())
		MOUSE_BUTTON_WHEEL_DOWN:
			bench.camera.zoom(event.factor, _world_pointer())
		MOUSE_BUTTON_MIDDLE:
			_sliding = event.pressed
		MOUSE_BUTTON_RIGHT:
			_turning = event.pressed and not event.shift_pressed
			_sliding = event.pressed and event.shift_pressed
		MOUSE_BUTTON_LEFT:
			_on_left_button(event)


func _on_left_button(event: InputEventMouseButton) -> void:
	get_viewport().gui_release_focus()
	if event.pressed and event.alt_pressed:
		_turning = true
	elif event.pressed:
		_pressing = true
		bench.tool.press(_pointer, _picked(event.position))
	else:
		_turning = false
		if _pressing:
			_pressing = false
			bench.tool.release(_pointer)


func _on_motion(event: InputEventMouseMotion) -> void:
	if _turning:
		bench.camera.turn(event.relative)
		return
	if _sliding:
		bench.camera.drag(event.relative, get_viewport().get_visible_rect().size.y)
		return
	_point(event.position, event.shift_pressed)
	if _pressing:
		bench.tool.drag(_pointer)
		return
	_marks.hover(_marks.mark_at(event.position))
	bench.tool.hover(_pointer)
	_overlay.show_preview(bench.tool.preview())
	_overlay.hover(_pointer.ground)
	var watched := _overlay.watch.share_at(_pointer.ground) if _overlay.show_watch and _pointer.on_ground else -1.0
	_status.point_at(_pointer.ground, watched)


func _on_key(event: InputEventKey) -> bool:
	_point(_pointer.screen, event.shift_pressed)
	if event.is_command_or_control_pressed():
		return _on_command(event)
	if _on_time_key(event):
		return true
	match event.physical_keycode:
		KEY_1:
			bench.take_up(SelectTool.new(bench))
		KEY_2:
			bench.take_up(GuardTool.new(bench))
		KEY_3:
			bench.take_up(WalkTool.new(bench))
		KEY_4:
			bench.take_up(CheckpointTool.new(bench))
		KEY_5:
			bench.take_up(AreaTool.new(bench))
		KEY_6:
			bench.take_up(PlaceTool.new(bench))
		KEY_0:
			bench.camera.whole_level()
		KEY_T:
			bench.camera.toggle_overhead()
		KEY_F:
			if bench.selection.subject:
				bench.camera.frame(bench.selection.spot, 25.0)
		KEY_G:
			_open_finder()
		KEY_H:
			_help.visible = not _help.visible
		KEY_C:
			_copy_whereabouts()
		KEY_P:
			_play(event.shift_pressed)
		KEY_R:
			_turn(-TURN_BY if event.shift_pressed else TURN_BY)
		KEY_K:
			bench.arrive_now()
		KEY_L:
			bench.leave_now()
		KEY_DELETE, KEY_BACKSPACE:
			bench.remove_selected()
		KEY_ESCAPE:
			_back_out()
		_:
			return false
	return true


func _on_time_key(event: InputEventKey) -> bool:
	var step := LevelClock.TICKS_PER_SECOND if event.shift_pressed else 1
	match event.physical_keycode:
		KEY_SPACE:
			bench.playhead.toggle()
		KEY_LEFT:
			bench.playhead.nudge(-step)
		KEY_RIGHT:
			bench.playhead.nudge(step)
		KEY_UP:
			bench.step_to_key(-1)
		KEY_DOWN:
			bench.step_to_key(1)
		KEY_HOME:
			bench.playhead.seek(0)
		KEY_BRACKETLEFT:
			bench.playhead.change_rate(-1)
		KEY_BRACKETRIGHT:
			bench.playhead.change_rate(1)
		_:
			return false
	return true


func _on_command(event: InputEventKey) -> bool:
	match event.keycode:
		KEY_Z:
			if event.shift_pressed:
				bench.redo()
			else:
				bench.undo()
		KEY_D:
			bench.duplicate_selected(_pointer.ground)
		KEY_S:
			bench.history.save()
			bench.say("Saved. The editor also saves by itself.")
		KEY_C:
			_copy_whereabouts()
		_:
			return false
	return true


func _turn(by: float) -> void:
	var placing := bench.tool as PlaceTool
	if placing:
		placing.yaw = wrapf(placing.yaw + by, -PI, PI)
	bench.turn_selected(by)


func _back_out() -> void:
	if _help.visible:
		_help.hide()
	elif bench.tool is SelectTool:
		bench.selection.clear()
	else:
		bench.take_up(SelectTool.new(bench))


func _copy_whereabouts() -> void:
	var at := _pointer.ground if _pointer.on_ground else bench.selection.spot
	if not at.is_finite():
		return
	var written := bench.whereabouts(at)
	DisplayServer.clipboard_set(written)
	bench.say("Copied %s" % written)


func _play(from_pointer: bool) -> void:
	if not from_pointer:
		bench.play_from_selected()
	elif _pointer.on_ground:
		play_asked.emit(bench.checkpoint_here(_pointer.ground))


func _point(screen: Vector2, snapped: bool) -> void:
	_pointer.screen = screen
	var under := bench.camera.ground_under(screen)
	_pointer.ground = Vector2(under.x, under.z)
	_pointer.snapped = snapped
	_pointer.hurried = snapped


func _world_pointer() -> Vector3:
	return bench.level.standing_at(_pointer.ground) if _pointer.on_ground else Vector3.INF


func _picked(screen: Vector2) -> Mark:
	var mark := _marks.mark_at(screen)
	if mark:
		return mark
	var hit := bench.physics.ray(bench.camera.project_ray_origin(screen), bench.camera.project_ray_normal(screen), PICK_REACH, PhysicsWorld.SCENERY)
	if not hit:
		return null
	var placed: Placement = _prop_at(hit.point) if hit.surface != PhysicsWorld.NO_SURFACE else _plant_at(Vector2(hit.point.x, hit.point.z))
	return Mark.of(placed, screen, 0.0) if placed else null


func _prop_at(point: Vector3) -> Prop:
	for placed in bench.level.props_around(point.x, point.z):
		var prop := placed as Prop
		var up := point.y - bench.level.height(prop.x, prop.z)
		if prop.covers(point.x, point.z, PROP_SKIN) and up <= prop.top + PROP_SKIN and up >= prop.bottom - PROP_SKIN:
			return prop
	return null


func _plant_at(at: Vector2) -> Plant:
	if not _top.layers.trees:
		return null
	return bench.level.plant_at(at)


func _build_panels() -> void:
	var layer := CanvasLayer.new()
	add_child(layer)
	_marks = MarkLayer.new(bench, _overlay.poses, _pointer)
	_marks.theme = Look.theme()
	_panels = Control.new()
	_panels.theme = Look.theme()
	_panels.set_anchors_preset(Control.PRESET_FULL_RECT)
	_panels.mouse_filter = Control.MOUSE_FILTER_IGNORE
	layer.add_child(_panels)
	_panels.add_child(_marks)
	_top = TopBar.new(bench)
	_status = StatusBar.new(bench)
	_timeline = Timeline.new(bench)
	_timeline.custom_minimum_size.y = TIMELINE_HEIGHT
	var middle := HBoxContainer.new()
	middle.size_flags_vertical = Control.SIZE_EXPAND_FILL
	middle.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var gap := Control.new()
	gap.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	gap.mouse_filter = Control.MOUSE_FILTER_IGNORE
	for part: Control in [Outliner.new(bench), gap, Inspector.new(bench)]:
		middle.add_child(part)
	var stack := VBoxContainer.new()
	stack.set_anchors_preset(Control.PRESET_FULL_RECT)
	stack.mouse_filter = Control.MOUSE_FILTER_IGNORE
	stack.add_theme_constant_override("separation", 0)
	for part: Control in [_top, middle, _status, _timeline]:
		stack.add_child(part)
	_panels.add_child(stack)
	_panels.add_child(_help)
	_build_finder()
	_top.layers_changed.connect(_apply_layers)


func _build_finder() -> void:
	_finder.placeholder_text = "MV-G7.42, 01:23+15, guard-2 or a name"
	_finder.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
	_finder.position = Vector2(-190.0, 70.0)
	_finder.custom_minimum_size = Vector2(380.0, 38.0)
	_finder.hide()
	_finder.text_submitted.connect(_find)
	_finder.focus_exited.connect(_finder.hide)
	_finder.gui_input.connect(_on_finder_input)
	_panels.add_child(_finder)


func _open_finder() -> void:
	_finder.clear()
	_finder.show()
	_finder.grab_focus()


func _on_finder_input(event: InputEvent) -> void:
	var key := event as InputEventKey
	if key and key.pressed and key.keycode == KEY_ESCAPE:
		_finder.release_focus()


func _find(written: String) -> void:
	_finder.release_focus()
	if not bench.go_to(written):
		bench.say("Nothing here is called %s" % written)


func _apply_layers() -> void:
	var layers := _top.layers
	_overlay.show_routes = layers.routes
	_overlay.show_sight = layers.sight
	_overlay.show_watch = layers.watch
	_overlay.show_grid = layers.grid
	_overlay.apply_layers()
	_marks.show_routes = layers.routes
	_marks.show_grid = layers.grid
	_marks.show_names = layers.names
	_view.show_grass(layers.grass)
	_view.show_leaves(layers.trees)


func _on_time() -> void:
	if bench.tool is WalkTool:
		_overlay.show_preview(bench.tool.preview())


func _on_tool() -> void:
	_overlay.show_preview(bench.tool.preview())
