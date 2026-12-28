class_name Main
extends Node

const LEVEL := "marrow_valley"
const LINES_DRAWN := 1200.0
const LEAST_SCALE := 0.5

var _level: Level
var _view: LevelView
var _editor: WorldEditor


func _ready() -> void:
	get_window().size_changed.connect(_fit_detail)
	_fit_detail()
	_level = LevelStore.load_level(LEVEL)
	_view = LevelView.new(_level)
	add_child(_view)
	_editor = WorldEditor.new(_level, _view)
	add_child(_editor)


func _fit_detail() -> void:
	get_window().scaling_3d_scale = clampf(LINES_DRAWN / get_window().size.y, LEAST_SCALE, 1.0)
