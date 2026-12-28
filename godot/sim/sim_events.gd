class_name SimEvents
extends RefCounted

var list: Array[SimEvent] = []
var _delivered := 0


func add(type: SimEvent.Type) -> SimEvent:
	var event := SimEvent.new(type)
	list.append(event)
	return event


func add_from(type: SimEvent.Type, who: int) -> void:
	add(type).who = who


func add_item(type: SimEvent.Type, item: Items.Kind) -> void:
	add(type).item = item


func begin_step() -> void:
	list = list.slice(_delivered)
	_delivered = 0


func end_step() -> void:
	_delivered = list.size()
