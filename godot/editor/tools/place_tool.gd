class_name PlaceTool
extends EditTool

const TO_THROW := " to throw"

var what: String
var yaw := 0.0


static func choices() -> Dictionary[String, Placement.Kind]:
	var all: Dictionary[String, Placement.Kind] = {}
	for look in PropKind.names():
		all[look] = Placement.Kind.PROP
	for species: String in Plant.REACH:
		all[species] = Placement.Kind.PLANT
	for item in Pickup.ITEMS:
		all[item + TO_THROW] = Placement.Kind.PICKUP
	return all


func _init(workbench: Workbench, chosen := "crate") -> void:
	super(workbench)
	what = chosen


func name() -> String:
	return "Place"


func hint() -> String:
	return "Click to place a %s. R turns it." % what


func press(at: Pointer, _picked: Mark) -> void:
	if not at.on_ground:
		return
	bench.add("Place %s" % what, make(at.spot))


func make(at: Vector2) -> Placement:
	var placed: Placement
	match choices()[what]:
		Placement.Kind.PLANT:
			placed = Plant.new_of(what, at)
		Placement.Kind.PICKUP:
			placed = Pickup.new_of(what.trim_suffix(TO_THROW), at)
		_:
			placed = _prop(at)
	placed.id = bench.level.unused_id(placed)
	return placed


func _prop(at: Vector2) -> Prop:
	var prop := Prop.new_of(what, at)
	prop.yaw = yaw
	if prop.made_as.form == PropKind.Form.ROCK:
		prop.seed_value = absi(hash(at)) & 0xffff
	return prop
