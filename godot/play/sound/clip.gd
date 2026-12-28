class_name Clip
extends RefCounted

var stream: AudioStream
var level: float


func _init(name: String, loudest: float) -> void:
	stream = load("res://play/sounds/%s.wav" % name)
	level = loudest
