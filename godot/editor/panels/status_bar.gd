class_name StatusBar
extends PanelContainer

const TOLD_FOR := 3.5

var _bench: Workbench
var _clock := Look.label("", Look.INK, Look.LARGE)
var _rate := Look.label("", Look.DIM, 13)
var _play: Button
var _said := Look.label("", Look.DIM, 13)
var _where := Look.label("", Look.STRAW)
var _saved := Look.label("", Look.FAINT, 13)
var _told_for := 0.0


func _init(bench: Workbench) -> void:
	_bench = bench
	add_theme_stylebox_override("panel", Look.box(Look.RAISED, 0, 6))
	var row := HBoxContainer.new()
	add_child(row)
	row.add_child(Look.button("|<", "Home: back to the start", func() -> void: bench.playhead.seek(0)))
	row.add_child(Look.button("-1", "Left: one frame back. Shift: one second", func() -> void: bench.playhead.nudge(-1)))
	_play = Look.button("Start", "Space", bench.playhead.toggle)
	_play.custom_minimum_size.x = 62.0
	row.add_child(_play)
	row.add_child(Look.button("+1", "Right: one frame on. Shift: one second", func() -> void: bench.playhead.nudge(1)))
	_clock.custom_minimum_size.x = 98.0
	row.add_child(_clock)
	row.add_child(Look.button("Slower", "[", func() -> void: bench.playhead.change_rate(-1)))
	_rate.custom_minimum_size.x = 38.0
	_rate.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	row.add_child(_rate)
	row.add_child(Look.button("Faster", "]", func() -> void: bench.playhead.change_rate(1)))
	_said.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_said.clip_text = true
	_said.add_theme_constant_override("margin_left", 12)
	row.add_child(_said)
	row.add_child(_where)
	row.add_child(_saved)
	bench.told.connect(_on_told)
	bench.playhead.moved.connect(_show_time)
	bench.history.changed.connect(_show_saved)
	bench.history.saved.connect(_show_saved)
	_show_time()
	_show_saved()


func point_at(at: Vector2, watched: float) -> void:
	if not at.is_finite():
		_where.text = ""
		return
	var near := _bench.level.place_near(at)
	var text := GridRef.text(_bench.level, at)
	if near:
		text += "  %s" % near.name
	if watched >= 0.0:
		text += "  watched %d%% of the time" % roundi(watched * 100.0)
	_where.text = text


func _process(delta: float) -> void:
	_told_for -= delta
	if _told_for <= 0.0:
		_said.text = _bench.tool.hint()
		_said.add_theme_color_override("font_color", Look.DIM)


func _on_told(what: String) -> void:
	_said.text = what
	_said.add_theme_color_override("font_color", Look.INK)
	_told_for = TOLD_FOR


func _show_time() -> void:
	_clock.text = LevelClock.text(_bench.playhead.tick)
	_play.text = "Pause" if _bench.playhead.playing else "Start"
	_rate.text = "%sx" % _bench.playhead.rate


func _show_saved() -> void:
	_saved.text = "Could not save" if _bench.history.failed else ("Saving" if _bench.history.unsaved else "Saved")
