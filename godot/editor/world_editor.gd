class_name WorldEditor
extends Node3D

signal play_asked(from: Checkpoint)

const TIMELINE_HEIGHT := 168.0
const TURN_BY := PI / 12.0

var bench: Workbench

var _view: LevelView
var _overlay: WorldOverlay
var _handles: HandleLayer
var _picker: Picker
var _pointer := Pointer.new()
var _shortcuts := Shortcuts.new()
var _status: StatusBar
var _help := HelpSheet.new()
var _finder: Finder
var _trail := RunTrail.new()
var _panels := Control.new()
var _turning := false
var _sliding := false
var _pressing := false


func _init(level: Level, view: LevelView) -> void:
	bench = Workbench.new(level)
	bench.take_up_tool(Toolbox.SELECT)
	_view = view
	_overlay = WorldOverlay.new(bench, view)
	_picker = Picker.new(bench)
	add_child(bench.camera)
	add_child(_overlay)
	_build_panels()
	_bind_keys()
	bench.tool_changed.connect(_show_preview)
	bench.layers.changed.connect(_show_growth)
	bench.play_asked.connect(play_asked.emit)


func _ready() -> void:
	hold(true)


func _exit_tree() -> void:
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
		_show_growth()
	else:
		bench.tool.put_down()
		bench.playhead.playing = false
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
	_point(_pointer.screen)
	bench.camera.step(delta, Vector2(keys.x, keys.y), keys.z, Input.is_key_pressed(KEY_SHIFT))
	_view.look_from(bench.camera.global_position)
	_overlay.step()
	_overlay.hover(_pointer.ground)
	_status.point_at(_pointer.ground, _overlay.watched_share(_pointer.ground))
	_handles.play_spot = _trail.at_tick(bench.playhead.tick)
	_handles.queue_redraw()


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
		if _shortcuts.press(key):
			get_viewport().set_input_as_handled()


func _on_button(event: InputEventMouseButton) -> void:
	_pointer.shifted = event.shift_pressed
	_point(event.position)
	match event.button_index:
		MOUSE_BUTTON_WHEEL_UP when event.pressed:
			bench.camera.zoom(-event.factor, _world_pointer())
		MOUSE_BUTTON_WHEEL_DOWN when event.pressed:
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
		_show_preview()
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
	_pointer.shifted = event.shift_pressed
	_point(event.position)
	if _pressing:
		bench.tool.drag(_pointer)
		return
	_handles.hover(_handles.handle_at(event.position))
	bench.tool.hover(_pointer)
	_show_preview()


func _bind_keys() -> void:
	const SHIFT := KEY_MASK_SHIFT
	const SECOND := LevelClock.TICKS_PER_SECOND
	var command := Shortcuts.command
	var playhead := bench.playhead
	_shortcuts.on(KEY_SPACE, playhead.toggle)
	_shortcuts.on(KEY_LEFT, playhead.nudge.bind(-1), true)
	_shortcuts.on(KEY_RIGHT, playhead.nudge.bind(1), true)
	_shortcuts.on(SHIFT | KEY_LEFT, playhead.nudge.bind(-SECOND), true)
	_shortcuts.on(SHIFT | KEY_RIGHT, playhead.nudge.bind(SECOND), true)
	_shortcuts.on(KEY_UP, bench.step_to_key.bind(-1), true)
	_shortcuts.on(KEY_DOWN, bench.step_to_key.bind(1), true)
	_shortcuts.on(KEY_HOME, playhead.seek.bind(0))
	_shortcuts.on(KEY_BRACKETLEFT, playhead.change_rate.bind(-1))
	_shortcuts.on(KEY_BRACKETRIGHT, playhead.change_rate.bind(1))
	for index in Toolbox.NAMES.size():
		_shortcuts.on(KEY_1 + index, bench.take_up_tool.bind(index))
	_shortcuts.on(KEY_0, bench.camera.whole_level)
	_shortcuts.on(KEY_T, bench.camera.toggle_overhead)
	_shortcuts.on(KEY_F, bench.look_at_selected)
	_shortcuts.on(KEY_G, _finder.ask)
	_shortcuts.on(KEY_H, func() -> void: _help.visible = not _help.visible)
	_shortcuts.on(KEY_C, _copy_whereabouts)
	_shortcuts.on(command | KEY_C, _copy_whereabouts)
	_shortcuts.on(KEY_P, bench.play_from_selected)
	_shortcuts.on(SHIFT | KEY_P, _play_from_pointer)
	_shortcuts.on(KEY_R, _turn.bind(TURN_BY), true)
	_shortcuts.on(SHIFT | KEY_R, _turn.bind(-TURN_BY), true)
	_shortcuts.on(KEY_K, bench.arrive_now)
	_shortcuts.on(KEY_L, bench.leave_now)
	_shortcuts.on(KEY_DELETE, bench.remove_selected)
	_shortcuts.on(KEY_BACKSPACE, bench.remove_selected)
	_shortcuts.on(KEY_ESCAPE, _back_out)
	_shortcuts.on(command | KEY_Z, bench.undo, true)
	_shortcuts.on(command | SHIFT | KEY_Z, bench.redo, true)
	_shortcuts.on(command | KEY_D, func() -> void: bench.duplicate_selected(_pointer.ground))
	_shortcuts.on(command | KEY_S, bench.save)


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
		bench.take_up_tool(Toolbox.SELECT)


func _copy_whereabouts() -> void:
	var at := _pointer.ground if _pointer.on_ground else bench.selection.spot
	if not at.is_finite():
		return
	var written := bench.whereabouts(at)
	DisplayServer.clipboard_set(written)
	bench.say("Copied %s" % written)


func _play_from_pointer() -> void:
	if _pointer.on_ground:
		play_asked.emit(bench.checkpoint_here(_pointer.ground))


func _point(screen: Vector2) -> void:
	_pointer.screen = screen
	var under := bench.camera.ground_under(screen)
	_pointer.ground = Vector2(under.x, under.z)


func _world_pointer() -> Vector3:
	return bench.level.standing_at(_pointer.ground) if _pointer.on_ground else Vector3.INF


func _picked(screen: Vector2) -> Handle:
	var handle := _handles.handle_at(screen)
	if handle:
		return handle
	var placed := _picker.under(screen)
	return Handle.of(placed, screen, 0.0) if placed else null


func _show_preview() -> void:
	_overlay.show_preview(bench.tool.preview())


func _show_growth() -> void:
	_view.show_grass(bench.layers.shows(Layers.Kind.GRASS))
	_view.show_leaves(bench.layers.shows(Layers.Kind.TREES))


func _build_panels() -> void:
	_handles = HandleLayer.new(bench, _overlay.poses, _pointer)
	_status = StatusBar.new(bench)
	_finder = Finder.new(bench)
	var timeline := Timeline.new(bench)
	timeline.custom_minimum_size.y = TIMELINE_HEIGHT
	var gap := Control.new()
	gap.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	gap.mouse_filter = Control.MOUSE_FILTER_IGNORE
	gap.resized.connect(func() -> void: bench.camera.show_within(gap.get_global_rect(), _panels.size))
	var middle := HBoxContainer.new()
	middle.size_flags_vertical = Control.SIZE_EXPAND_FILL
	middle.mouse_filter = Control.MOUSE_FILTER_IGNORE
	for part: Control in [Outliner.new(bench), gap, Inspector.new(bench)]:
		middle.add_child(part)
	var stack := VBoxContainer.new()
	stack.set_anchors_preset(Control.PRESET_FULL_RECT)
	stack.mouse_filter = Control.MOUSE_FILTER_IGNORE
	stack.add_theme_constant_override("separation", 0)
	for part: Control in [TopBar.new(bench), middle, _status, timeline]:
		stack.add_child(part)
	_panels.theme = Look.theme()
	_panels.set_anchors_preset(Control.PRESET_FULL_RECT)
	_panels.mouse_filter = Control.MOUSE_FILTER_IGNORE
	for part: Control in [_handles, stack, _help, _finder]:
		_panels.add_child(part)
	var layer := CanvasLayer.new()
	layer.add_child(_panels)
	add_child(layer)
