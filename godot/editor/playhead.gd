class_name Playhead
extends RefCounted

signal moved

const RATES: Array[float] = [0.25, 0.5, 1.0, 2.0, 4.0, 8.0]
const USUAL_RATE := 2

var length: int
var playing := false
var rate_index := USUAL_RATE

var tick: int:
	get:
		return int(_time)
var part: float:
	get:
		return _time - floorf(_time)
var rate: float:
	get:
		return RATES[rate_index]

var _time := 0.0


func _init(level_length: int) -> void:
	length = level_length


func seek(target: int) -> void:
	_go(float(target))


func nudge(ticks: int) -> void:
	playing = false
	_go(float(tick + ticks))


func toggle() -> void:
	playing = not playing
	if playing and tick >= length:
		_time = 0.0
	moved.emit()


func step(delta: float) -> void:
	if not playing:
		return
	_go(_time + delta * rate * LevelClock.TICKS_PER_SECOND)
	if tick >= length:
		playing = false


func change_rate(by: int) -> void:
	rate_index = clampi(rate_index + by, 0, RATES.size() - 1)
	moved.emit()


func _go(target: float) -> void:
	_time = clampf(target, 0.0, length)
	moved.emit()
