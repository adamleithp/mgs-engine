class_name Timeline
extends Control

const NAMES := 168.0
const RULER := 32.0
const LANE := 27.0
const EDGE := 6.0
const LEAST_CLIP := 7.0
const CLOSEST := 6.0
const ZOOM_STEP := 1.15
const TICK_STEPS: Array[int] = [1, 10, 30, 60, 300, 600, 1800, 3600, 18000]
const LEGIBLE := 74.0
const LABEL := 50.0
const FLAG_TOP := 16.0

enum Grip { NONE, SCRUB, MOVE, START, END, RETURN, PAN }

var _bench: Workbench
var _from := 0.0
var _per_pixel := 12.0
var _scrolled := 0.0
var _grip := Grip.NONE
var _guard: GuardPost
var _stop := 0
var _grabbed := 0
var _held: Dictionary
var _font: Font
var _hover := Vector2.INF


func _init(bench: Workbench) -> void:
	_bench = bench
	clip_contents = true
	focus_mode = Control.FOCUS_NONE
	custom_minimum_size.y = RULER + LANE * 5.0
	bench.playhead.moved.connect(_on_moved)
	bench.selection.changed.connect(queue_redraw)
	bench.history.changed.connect(queue_redraw)
	bench.level.changed.connect(_on_level_changed)
	mouse_exited.connect(_on_left)


func _ready() -> void:
	_font = get_theme_default_font()
	fit.call_deferred()


func fit() -> void:
	_from = 0.0
	_per_pixel = _bench.level.length / maxf(1.0, size.x - NAMES - 12.0)
	queue_redraw()


func tick_at(x: float) -> int:
	return roundi(_from + (x - NAMES) * _per_pixel)


func x_at(tick: float) -> float:
	return NAMES + (tick - _from) / _per_pixel


func _gui_input(event: InputEvent) -> void:
	var button := event as InputEventMouseButton
	var motion := event as InputEventMouseMotion
	var swipe := event as InputEventPanGesture
	var pinch := event as InputEventMagnifyGesture
	if button:
		_on_button(button)
	elif motion:
		_hover = motion.position
		_on_motion(motion)
		queue_redraw()
	elif swipe:
		_scroll(swipe.delta.x * 40.0, swipe.delta.y * 12.0)
	elif pinch:
		_zoom(1.0 / pinch.factor, pinch.position.x)
	if button or motion or swipe or pinch:
		accept_event()


func _on_button(event: InputEventMouseButton) -> void:
	if event.pressed:
		match event.button_index:
			MOUSE_BUTTON_WHEEL_UP:
				_wheel(event, -1.0)
			MOUSE_BUTTON_WHEEL_DOWN:
				_wheel(event, 1.0)
			MOUSE_BUTTON_LEFT:
				_grab(event)
			MOUSE_BUTTON_MIDDLE, MOUSE_BUTTON_RIGHT:
				_grip = Grip.PAN
	elif _grip != Grip.NONE and event.button_index in [MOUSE_BUTTON_LEFT, MOUSE_BUTTON_MIDDLE, MOUSE_BUTTON_RIGHT]:
		if _grip != Grip.SCRUB and _grip != Grip.PAN:
			_bench.history.finish()
		_grip = Grip.NONE


func _wheel(event: InputEventMouseButton, way: float) -> void:
	if event.shift_pressed:
		_scroll(way * 60.0, 0.0)
	else:
		_zoom(pow(ZOOM_STEP, way), event.position.x)


func _grab(event: InputEventMouseButton) -> void:
	_grabbed = tick_at(event.position.x)
	if event.position.x < NAMES:
		_pick_name(event.position)
		return
	var flag := _checkpoint_at(event.position)
	if flag:
		_bench.selection.pick(flag)
		_bench.playhead.seek(flag.tick)
		return
	_grip = _grip_at(event.position)
	if _grip == Grip.SCRUB:
		_scrub(event.position.x)
		return
	_bench.selection.pick(_guard, _stop)
	if event.double_click:
		_bench.playhead.seek(_guard.stops[_stop].arrives)
		_bench.camera.frame(_guard.stops[_stop].at, 35.0)
		_grip = Grip.NONE
		return
	_held = _guard.write()
	_bench.history.begin("Retime %s" % _guard.id)


func _on_motion(event: InputEventMouseMotion) -> void:
	match _grip:
		Grip.NONE:
			mouse_default_cursor_shape = _cursor_at(event.position)
		Grip.SCRUB:
			_scrub(event.position.x)
		Grip.PAN:
			_scroll(-event.relative.x, -event.relative.y)
		_:
			_retime(tick_at(event.position.x) - _grabbed, event.shift_pressed)


func _retime(shift: int, ripple: bool) -> void:
	var twin := GuardPost.new()
	twin.read(_held)
	var stop := twin.stops[_stop]
	match _grip:
		Grip.MOVE:
			Timetable.arrive(twin, _stop, stop.arrives + shift, ripple)
		Grip.START:
			Timetable.start_hold(twin, _stop, stop.arrives + shift)
		Grip.END:
			Timetable.leave(twin, _stop, stop.leaves + shift, ripple)
		Grip.RETURN:
			Timetable.return_at(twin, twin.back_at + shift)
	_bench.history.rewrite(_guard, twin.write())


func _scrub(x: float) -> void:
	_bench.playhead.playing = false
	_bench.playhead.seek(tick_at(x))


func _pick_name(at: Vector2) -> void:
	var lane := _lane_at(at.y)
	if lane >= 0:
		_bench.selection.pick(_bench.level.guards[lane])


func _lane_at(y: float) -> int:
	var lane := floori((y - RULER + _scrolled) / LANE)
	return lane if y > RULER and lane >= 0 and lane < _bench.level.guards.size() else -1


func _grip_at(at: Vector2) -> Grip:
	var lane := _lane_at(at.y)
	if lane < 0:
		return Grip.SCRUB
	var guard := _bench.level.guards[lane]
	for i in guard.stops.size():
		var from := x_at(guard.stops[i].arrives)
		var to := maxf(x_at(guard.stops[i].leaves), from + LEAST_CLIP)
		if at.x < from - EDGE * 0.5 or at.x > to + EDGE:
			continue
		_guard = guard
		_stop = i
		if at.x > to - EDGE * 0.5:
			return Grip.END
		return Grip.START if at.x < from + EDGE * 0.5 and to - from > EDGE * 3.0 else Grip.MOVE
	if guard.ending == GuardPost.Ending.REPEAT and absf(at.x - x_at(guard.back_at)) < EDGE:
		_guard = guard
		_stop = guard.stops.size() - 1
		return Grip.RETURN
	return Grip.SCRUB


func _cursor_at(at: Vector2) -> Control.CursorShape:
	if at.x < NAMES:
		return Control.CURSOR_POINTING_HAND
	match _grip_at(at):
		Grip.MOVE:
			return Control.CURSOR_DRAG
		Grip.START, Grip.END, Grip.RETURN:
			return Control.CURSOR_HSIZE
	return Control.CURSOR_ARROW


func _checkpoint_at(at: Vector2) -> Checkpoint:
	if at.y > RULER:
		return null
	for checkpoint in _bench.level.checkpoints:
		if absf(x_at(checkpoint.tick) + 4.0 - at.x) < 7.0 and at.y > FLAG_TOP - 2.0:
			return checkpoint
	return null


func _zoom(by: float, x: float) -> void:
	var under := _from + (x - NAMES) * _per_pixel
	var widest := _bench.level.length / maxf(1.0, size.x - NAMES - 12.0)
	_per_pixel = clampf(_per_pixel * by, 1.0 / CLOSEST, widest)
	_from = under - (x - NAMES) * _per_pixel
	_scroll(0.0, 0.0)


func _scroll(x: float, y: float) -> void:
	var shown := (size.x - NAMES - 12.0) * _per_pixel
	_from = clampf(_from + x * _per_pixel, 0.0, maxf(0.0, _bench.level.length - shown))
	_scrolled = clampf(_scrolled + y, 0.0, maxf(0.0, _bench.level.guards.size() * LANE - (size.y - RULER)))
	queue_redraw()


func _on_moved() -> void:
	var x := x_at(_bench.playhead.tick)
	if _grip == Grip.NONE and (x < NAMES or x > size.x - 12.0):
		_from = clampf(_bench.playhead.tick - (size.x - NAMES) * _per_pixel * 0.2, 0.0, _bench.level.length)
		_scroll(0.0, 0.0)
	queue_redraw()


func _on_level_changed(_placed: Placement) -> void:
	queue_redraw()


func _on_left() -> void:
	_hover = Vector2.INF
	queue_redraw()


func _draw() -> void:
	draw_rect(Rect2(Vector2.ZERO, size), Look.GROUND)
	for lane in _bench.level.guards.size():
		_draw_lane(lane)
	_draw_ruler()
	_draw_names()
	_draw_playhead()


func _draw_lane(lane: int) -> void:
	var top := RULER + lane * LANE - _scrolled
	if top > size.y or top + LANE < RULER:
		return
	var guard := _bench.level.guards[lane]
	var chosen := _bench.selection.guard == guard
	if chosen:
		draw_rect(Rect2(NAMES, top, size.x, LANE), Color(Look.RAISED, 0.7))
	draw_line(Vector2(0, top + LANE), Vector2(size.x, top + LANE), Color(Look.LINE, 0.5))
	var round := guard.round
	var laps := 1
	if round.lap_ticks:
		laps = ceili(float(_bench.level.length - round.first_tick()) / round.lap_ticks)
	for lap in laps:
		var shift := lap * round.lap_ticks
		if x_at(shift + guard.stops[0].arrives) > size.x:
			break
		if lap > 0 and x_at(shift + guard.back_at) < NAMES:
			continue
		_draw_lap(guard, top, shift, 1.0 if lap == 0 else 0.32, chosen)


func _draw_lap(guard: GuardPost, top: float, shift: int, strength: float, chosen: bool) -> void:
	var colour := GuardColours.of(_bench.level, guard)
	var middle := top + LANE * 0.5
	for leg in guard.round.legs:
		var paint := RouteRibbon.pace_colour(leg, colour)
		draw_line(Vector2(x_at(leg.starts + shift), middle), Vector2(x_at(leg.ends + shift), middle), Color(paint, strength * 0.9), 3.0 if paint == colour else 5.0)
	if guard.ending == GuardPost.Ending.STAY:
		draw_line(Vector2(x_at(guard.stops[-1].leaves), middle), Vector2(size.x, middle), Color(colour, 0.25), 9.0)
	for i in guard.stops.size():
		var stop := guard.stops[i]
		var from := x_at(stop.arrives + shift)
		var wide := maxf(x_at(stop.leaves + shift) - from, LEAST_CLIP)
		var clip := Rect2(from, top + 4.0, wide, LANE - 8.0)
		var picked := chosen and _bench.selection.stop == i and shift == 0
		draw_rect(clip, Color(Look.INK if picked else colour, strength * Look.HOLD_ALPHA))
		if wide > 14.0:
			draw_string(_font, Vector2(from + 4.0, middle + 4.5), str(i + 1), HORIZONTAL_ALIGNMENT_LEFT, wide - 4.0, Look.SMALL, Color(Look.GROUND, maxf(strength, 0.6)))
	if guard.ending == GuardPost.Ending.REPEAT and shift == 0:
		var x := x_at(guard.back_at)
		draw_arc(Vector2(x, middle), 6.0, -PI * 0.8, PI * 0.8, 16, colour, 2.0, true)


func _draw_ruler() -> void:
	draw_rect(Rect2(0, 0, size.x, RULER), Look.PANEL)
	var step := TICK_STEPS[-1]
	for candidate in TICK_STEPS:
		if candidate / _per_pixel >= LEGIBLE:
			step = candidate
			break
	var tick := int(maxf(0.0, _from) / step) * step
	while x_at(tick) < size.x:
		var x := x_at(tick)
		var text := LevelClock.text(tick)
		draw_line(Vector2(x, RULER - 7.0), Vector2(x, RULER), Look.FAINT)
		draw_line(Vector2(x, RULER), Vector2(x, size.y), Color(Look.LINE, 0.35))
		if x + LABEL < size.x:
			draw_string(_font, Vector2(x + 3.0, 12.0), text if step < 60 else text.get_slice("+", 0), HORIZONTAL_ALIGNMENT_LEFT, -1, 11, Look.DIM)
		tick += step
	for checkpoint in _bench.level.checkpoints:
		var x := x_at(checkpoint.tick)
		var colour := Look.INK if _bench.selection.subject == checkpoint else Look.STRAW
		draw_line(Vector2(x, FLAG_TOP), Vector2(x, RULER), colour, 1.5)
		draw_colored_polygon(PackedVector2Array([Vector2(x, FLAG_TOP), Vector2(x + 9.0, FLAG_TOP + 4.0), Vector2(x, FLAG_TOP + 8.0)]), colour)


func _draw_names() -> void:
	draw_rect(Rect2(0, RULER, NAMES, size.y), Look.PANEL)
	draw_rect(Rect2(0, 0, NAMES, RULER), Look.PANEL)
	for lane in _bench.level.guards.size():
		var top := RULER + lane * LANE - _scrolled
		if top < RULER - LANE * 0.5:
			continue
		var guard := _bench.level.guards[lane]
		if _bench.selection.guard == guard:
			draw_rect(Rect2(0, top, NAMES, LANE), Look.RAISED)
		draw_circle(Vector2(16.0, top + LANE * 0.5), 5.0, GuardColours.of(_bench.level, guard), true, -1.0, true)
		draw_string(_font, Vector2(28.0, top + LANE * 0.5 + 5.0), guard.name, HORIZONTAL_ALIGNMENT_LEFT, NAMES - 34.0, 13, Look.INK)
	draw_line(Vector2(NAMES, 0), Vector2(NAMES, size.y), Look.LINE)


func _draw_playhead() -> void:
	if _hover.is_finite() and _hover.x > NAMES and _grip == Grip.NONE:
		var tick := maxi(0, tick_at(_hover.x))
		draw_line(Vector2(_hover.x, 0), Vector2(_hover.x, size.y), Color(Look.INK, 0.25))
		draw_string(_font, Vector2(_hover.x + 5.0, size.y - 6.0), LevelClock.text(tick), HORIZONTAL_ALIGNMENT_LEFT, -1, 11, Look.DIM)
	var x := x_at(_bench.playhead.tick)
	if x < NAMES - 1.0:
		return
	draw_line(Vector2(x, 0), Vector2(x, size.y), Look.INK, 2.0)
	draw_colored_polygon(PackedVector2Array([Vector2(x - 6.0, 0), Vector2(x + 6.0, 0), Vector2(x, 9.0)]), Look.INK)
