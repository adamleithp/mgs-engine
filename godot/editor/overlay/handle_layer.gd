class_name HandleLayer
extends Control

const REACH := 7.0
const STOP_SIZE := 10.0
const DOT := 3.5
const FLAG := 9.0
const BODY_REACH := 16.0
const SQUARE_LEGIBLE := 90.0
const LEGIBLE_BODY := 16.0
const CHEST := 1.0
const OVER_HEAD := 2.1

var play_spot := Vector3.INF

var _bench: Workbench
var _poses: Dictionary[String, RoundPose]
var _handles: Array[Handle] = []
var _hovered: Handle
var _pointer: Pointer
var _font: Font
var _written: Array[Rect2] = []


func _init(bench: Workbench, poses: Dictionary[String, RoundPose], pointer: Pointer) -> void:
	_bench = bench
	_poses = poses
	_pointer = pointer
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_preset(Control.PRESET_FULL_RECT)


func _ready() -> void:
	_font = get_theme_default_font()


func handle_at(screen: Vector2) -> Handle:
	var best: Handle = null
	var least := INF
	for handle in _handles:
		var away := handle.screen.distance_to(screen) - handle.radius
		if away < REACH and away < least:
			least = away
			best = handle
	return best


func hover(handle: Handle) -> void:
	_hovered = handle
	mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND if handle else Control.CURSOR_ARROW


func _draw() -> void:
	_handles.clear()
	var show_names := _bench.layers.shows(Layers.Kind.NAMES)
	_written.clear()
	for guard in _bench.level.guards:
		_draw_guard(guard, show_names)
	for checkpoint in _bench.level.checkpoints:
		_draw_checkpoint(checkpoint, show_names)
	if show_names:
		_draw_places()
		_draw_pickups()
	if _bench.layers.shows(Layers.Kind.GRID):
		_draw_squares()
	if play_spot.is_finite() and _in_front(play_spot):
		var at := _project(play_spot)
		draw_circle(at, 6.0, Look.INK)
		_write(at + Vector2(10, 5), "you, last run", Look.INK)
	_draw_caption()


func _project(world: Vector3) -> Vector2:
	return _bench.camera.unproject_position(world)


func _in_front(world: Vector3) -> bool:
	return not _bench.camera.is_position_behind(world)


func _on_screen(at: Vector2) -> bool:
	return Rect2(Vector2.ZERO, size).grow(FLAG * 2.0).has_point(at)


func _write(at: Vector2, text: String, colour: Color, size_of := Look.SMALL, centred := false) -> void:
	var from := at
	if centred:
		from.x -= _font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, size_of).x * 0.5
	draw_string_outline(_font, from, text, HORIZONTAL_ALIGNMENT_LEFT, -1, size_of, 5, Color(Look.GROUND, 0.85))
	draw_string(_font, from, text, HORIZONTAL_ALIGNMENT_LEFT, -1, size_of, colour)


func _write_if_clear(at: Vector2, text: String, colour: Color, size_of := Look.SMALL, centred := false) -> void:
	var extent := _font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, size_of)
	var box := Rect2(at - Vector2(extent.x * 0.5 if centred else 0.0, extent.y * 0.75), extent)
	for other in _written:
		if other.intersects(box):
			return
	_written.append(box)
	_write(at, text, colour, size_of, centred)


func _draw_squares() -> void:
	var level := _bench.level
	var across := int(level.half_size * 2.0) / GridRef.SQUARE
	var bounds := Rect2(Vector2.ZERO, size).grow(20.0)
	for i in across:
		for j in across:
			var corner := Vector2(i, j) * GridRef.SQUARE - Vector2.ONE * level.half_size
			var here := level.standing_at(corner + Vector2.ONE * 0.3)
			if not _in_front(here):
				continue
			var at := _project(here)
			if not bounds.has_point(at):
				continue
			var wide := at.distance_to(_project(here + _bench.camera.global_basis.x * GridRef.SQUARE))
			var text := "%s%d" % [GridRef.column(i), j + 1]
			if wide > SQUARE_LEGIBLE:
				_write_if_clear(at + Vector2(4, 14), text, Color(Look.INK, 0.65))
			elif wide > 24.0:
				_write_if_clear(_project(level.standing_at(corner + Vector2.ONE * 5.0)), text, Color(Look.INK, 0.45), 11, true)


func _draw_places() -> void:
	for place in _bench.level.places:
		var here := _bench.level.standing_at(place.at)
		if not _in_front(here):
			continue
		var at := _project(here)
		var chosen := _is_chosen(place)
		var colour := Look.STRAW if place.id == Place.GOAL else Look.DIM
		draw_circle(at, 3.0, colour)
		_write_if_clear(at + Vector2(0, -9), place.name, Look.INK if chosen else colour, 13 if chosen else Look.SMALL, true)
		_handles.append(Handle.of(place, at, 4.0))


func _draw_pickups() -> void:
	for pickup in _bench.level.pickups:
		var here := _bench.level.standing_at(pickup.at)
		if not _in_front(here) or here.distance_to(_bench.camera.global_position) > 70.0:
			continue
		var at := _project(here)
		draw_rect(Rect2(at - Vector2.ONE * 3.0, Vector2.ONE * 6.0), Look.STRAW)
		if _is_chosen(pickup) or _is_hovered(pickup):
			_write(at + Vector2(8, 4), pickup.item, Look.INK)
		_handles.append(Handle.of(pickup, at, 4.0))


func _draw_checkpoint(checkpoint: Checkpoint, named: bool) -> void:
	var here := _bench.level.standing_at(checkpoint.at)
	if not _in_front(here):
		return
	var foot := _project(here)
	if not _on_screen(foot):
		return
	var chosen := _is_chosen(checkpoint)
	var colour := Look.INK if chosen or _is_hovered(checkpoint) else Look.STRAW
	var top := foot + Vector2(0, -26)
	draw_line(foot, top, colour, 2.0, true)
	draw_colored_polygon(PackedVector2Array([top, top + Vector2(17, 6), top + Vector2(0, 12)]), colour)
	_draw_facing(here, checkpoint.yaw, colour, 1.8)
	_handles.append(Handle.of(checkpoint, foot + Vector2(4, -16), FLAG))
	if named or chosen:
		_write_if_clear(top + Vector2(21, 9), checkpoint.name, colour)


func _draw_guard(guard: GuardPost, named: bool) -> void:
	var colour := GuardColours.of(_bench.level, guard)
	var chosen := _bench.selection.guard == guard
	if _bench.layers.shows(Layers.Kind.ROUTES):
		for i in guard.stops.size():
			_draw_stop(guard, i, colour, chosen)
	var pose := _poses[guard.id]
	if not pose.on_duty or not _in_front(pose.position):
		return
	var chest := _project(pose.position + Vector3.UP * CHEST)
	var body := Handle.of(guard, chest, BODY_REACH - REACH)
	body.is_body = true
	_handles.append(body)
	if chest.distance_to(_project(pose.position)) < LEGIBLE_BODY:
		_draw_far_guard(chest, pose, colour)
	if _hovered and _hovered.is_body and _hovered.subject == guard:
		draw_arc(chest, BODY_REACH, 0.0, TAU, 32, Look.INK, 1.5, true)
	if named or chosen:
		_write_if_clear(_project(pose.position + Vector3.UP * OVER_HEAD) + Vector2(0, -4), guard.name, Look.INK if chosen else colour, 13 if chosen else Look.SMALL, true)


func _draw_far_guard(chest: Vector2, pose: RoundPose, colour: Color) -> void:
	var ahead := pose.position + Vector3(sin(pose.heading), CHEST, cos(pose.heading))
	var way := (_project(ahead) - chest).normalized()
	var side := way.orthogonal() * 7.0
	var arrow := PackedVector2Array([chest + way * 14.0, chest + side - way * 5.0, chest - side - way * 5.0])
	draw_colored_polygon(arrow, colour)
	arrow.append(arrow[0])
	draw_polyline(arrow, Look.GROUND, 1.5, true)


func _draw_stop(guard: GuardPost, index: int, colour: Color, chosen: bool) -> void:
	var stop := guard.stops[index]
	var here := _bench.level.standing_at(stop.at)
	if not _in_front(here):
		return
	var at := _project(here)
	var picked := chosen and _bench.selection.stop == index
	var hovered := _hovered != null and _hovered.subject == guard and _hovered.stop == index and not _hovered.is_body
	var reach := (STOP_SIZE if stop.holds > 0 else STOP_SIZE * 0.8) if chosen else DOT
	if chosen:
		draw_circle(at, reach + 2.0, Look.GROUND, true, -1.0, true)
		draw_circle(at, reach, Look.INK if picked else colour, true, -1.0, true)
		_write_number(at, index + 1)
		if not is_nan(stop.faces):
			_draw_facing(here, stop.faces, Look.INK if picked else colour, 1.8)
	else:
		draw_circle(at, reach, colour, true, -1.0, true)
	if hovered:
		draw_arc(at, reach + 5.0, 0.0, TAU, 32, Look.INK, 1.5, true)
		_write(at + Vector2(16, 4), "stop %d, %s" % [index + 1, LevelClock.text(stop.arrives)], Look.INK)
	var handle := Handle.of(guard, at, reach)
	handle.stop = index
	_handles.append(handle)


func _write_number(at: Vector2, number: int) -> void:
	var text := str(number)
	var wide := _font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, Look.SMALL).x
	draw_string(_font, at + Vector2(-wide * 0.5, 4.5), text, HORIZONTAL_ALIGNMENT_LEFT, -1, Look.SMALL, Look.GROUND)


func _draw_facing(here: Vector3, yaw: float, colour: Color, length: float) -> void:
	var tip := here + Vector3(sin(yaw), 0.0, cos(yaw)) * length
	if not _in_front(tip):
		return
	var from := _project(here)
	var to := _project(tip)
	var way := (to - from).normalized()
	draw_line(from, to, colour, 2.0, true)
	draw_line(to, to - way.rotated(0.5) * 7.0, colour, 2.0, true)
	draw_line(to, to - way.rotated(-0.5) * 7.0, colour, 2.0, true)


func _draw_caption() -> void:
	var caption := _bench.tool.caption()
	if caption:
		_write(_pointer.screen + Vector2(18, -10), caption, Look.INK, Look.USUAL)


func _is_chosen(placed: Placement) -> bool:
	return _bench.selection.subject == placed


func _is_hovered(placed: Placement) -> bool:
	return _hovered != null and _hovered.subject == placed
