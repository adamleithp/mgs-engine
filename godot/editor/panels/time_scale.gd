class_name TimeScale
extends RefCounted

const CLOSEST := 6.0
const RIGHT_MARGIN := 12.0

var left: float
var per_pixel := 12.0

var _length: int
var _from := 0.0
var _width := 1.0


func _init(length: int, left_edge: float) -> void:
	_length = length
	left = left_edge


func fit(width: float) -> void:
	var fitted := is_equal_approx(per_pixel, _widest())
	_width = maxf(1.0, width - left - RIGHT_MARGIN)
	per_pixel = _widest() if fitted else minf(per_pixel, _widest())
	scroll(0.0)


func tick_at(x: float) -> int:
	return roundi(_time_at(x))


func x_at(tick: float) -> float:
	return left + (tick - _from) / per_pixel


func first_shown() -> float:
	return _from


func zoom(by: float, x: float) -> void:
	var under := _time_at(x)
	per_pixel = clampf(per_pixel * by, 1.0 / CLOSEST, _widest())
	_from = under - (x - left) * per_pixel
	scroll(0.0)


func scroll(pixels: float) -> void:
	_from = clampf(_from + pixels * per_pixel, 0.0, maxf(0.0, _length - _width * per_pixel))


func follow(tick: int) -> void:
	var x := x_at(tick)
	if x < left or x > left + _width:
		_from = tick - _width * per_pixel * 0.2
		scroll(0.0)


func _time_at(x: float) -> float:
	return _from + (x - left) * per_pixel


func _widest() -> float:
	return _length / _width
