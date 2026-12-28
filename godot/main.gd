class_name Main
extends Node

const LEVEL := "marrow_valley"

var _level: Level
var _view: LevelView


func _ready() -> void:
	_level = LevelStore.load_level(LEVEL)
	_view = LevelView.new(_level)
	add_child(_view)
	_play()


func _play() -> void:
	var session := PlaySession.open(_level, _level.spawn, _view)
	session.left.connect(func() -> void:
		session.queue_free()
		_play())
	add_child(session)
