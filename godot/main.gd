class_name Main
extends Node

const LEVEL := "marrow_valley"
const STRAIGHT_INTO_PLAY := "--play"
const LINES_DRAWN := 1200.0
const LEAST_SCALE := 0.5

var _level: Level
var _view: LevelView
var _editor: WorldEditor
var _session: PlaySession
var _run: RunTrail


func _ready() -> void:
	get_window().size_changed.connect(_fit_detail)
	_fit_detail()
	_level = LevelStore.load_level(LEVEL)
	_view = LevelView.new(_level)
	add_child(_view)
	_editor = WorldEditor.new(_level, _view)
	_editor.play_asked.connect(_play)
	add_child(_editor)
	if STRAIGHT_INTO_PLAY in OS.get_cmdline_user_args():
		_play(_level.spawn)


func _process(_delta: float) -> void:
	if _session:
		_run.note(_session.sim.tick, _session.sim.player.position)


func _unhandled_key_input(event: InputEvent) -> void:
	if _session and not _session.running and event.is_action_pressed(Bindings.ESCAPE):
		_stop()
		get_viewport().set_input_as_handled()


func _play(from: Checkpoint) -> void:
	_editor.hold(false)
	_run = RunTrail.new()
	_session = PlaySession.open(_level, from, _view)
	_session.left.connect(_stop)
	add_child(_session)


func _stop() -> void:
	_session.queue_free()
	_session = null
	_editor.hold(true)
	_editor.show_run(_run)


func _fit_detail() -> void:
	get_window().scaling_3d_scale = clampf(LINES_DRAWN / get_window().size.y, LEAST_SCALE, 1.0)
