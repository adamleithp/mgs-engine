class_name SeededRandom
extends RefCounted

const WORD := 0xffffffff

var _state: int


func _init(seed_value: int) -> void:
	_state = seed_value & WORD


func next() -> float:
	_state = (_state + 0x6d2b79f5) & WORD
	var t := _state
	t = ((t ^ (t >> 15)) * (t | 1)) & WORD
	t ^= (t + (((t ^ (t >> 7)) * (t | 61)) & WORD)) & WORD
	return float((t ^ (t >> 14)) & WORD) / 4294967296.0


func within(least: float, most: float) -> float:
	return lerpf(least, most, next())


func spread(reach: float) -> float:
	return (next() - 0.5) * reach
