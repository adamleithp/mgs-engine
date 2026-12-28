class_name Pace
extends RefCounted

var speed: float
var turn_rate: float
var rethink_every: float
var chasing: bool


func _init(how_fast: float, turning: float, rethinking: float, keeps_up: bool) -> void:
	speed = how_fast
	turn_rate = turning
	rethink_every = rethinking
	chasing = keeps_up
