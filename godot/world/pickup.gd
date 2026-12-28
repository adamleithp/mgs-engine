class_name Pickup
extends Placement

const ITEMS: Array[String] = ["rock", "brick", "bottle", "tin"]

var item: String


static func new_of(name: String, target: Vector2) -> Pickup:
	var pickup := Pickup.new()
	pickup.item = name
	pickup.move_to(target)
	return pickup


func kind() -> Kind:
	return Kind.PICKUP


func read(written: Dictionary) -> void:
	super(written)
	item = written.item


func write() -> Dictionary:
	var written := super()
	written.item = item
	return written
