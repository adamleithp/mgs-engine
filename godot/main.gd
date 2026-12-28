class_name Main
extends Node

const LEVEL := "marrow_valley"

var _level: Level
var _view: LevelView
var _editor: WorldEditor


func _ready() -> void:
	_level = LevelStore.load_level(LEVEL)
	_view = LevelView.new(_level)
	add_child(_view)
	_editor = WorldEditor.new(_level, _view)
	add_child(_editor)
