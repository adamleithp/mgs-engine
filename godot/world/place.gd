class_name Place
extends Placement

const GOAL := "goal"

var name: String
var radius := 6.0


func kind() -> Kind:
	return Kind.PLACE


func title() -> String:
	return name


func read(written: Dictionary) -> void:
	super(written)
	name = written.name
	radius = written.radius


func write() -> Dictionary:
	var written := super()
	written.name = name
	written.radius = snappedf(radius, 0.01)
	return written
