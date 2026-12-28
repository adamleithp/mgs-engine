class_name PlaceTool
extends EditTool

static var makers: Dictionary[String, Callable] = _every_maker()

var what: String
var yaw := 0.0


func _init(workbench: Workbench, chosen := "crate") -> void:
	super(workbench)
	what = chosen


func name() -> String:
	return "Place"


func hint() -> String:
	return "Click to place a %s. R turns it." % what


func press(at: Pointer, _picked: Handle) -> void:
	if not at.on_ground:
		return
	bench.add("Place %s" % what, make(at.spot))


func make(at: Vector2) -> Placement:
	var placed: Placement = makers[what].call(at)
	placed.id = bench.level.unused_id(placed)
	var prop := placed as Prop
	if prop:
		prop.yaw = yaw
		if prop.made_as.form == PropKind.Form.ROCK:
			prop.seed_value = absi(hash(at)) & 0xffff
	return placed


static func _every_maker() -> Dictionary[String, Callable]:
	var all: Dictionary[String, Callable] = {}
	for look in PropKind.names():
		all[look] = func(at: Vector2) -> Placement: return Prop.new_of(look, at)
	for species: String in Plant.REACH:
		all[species] = func(at: Vector2) -> Placement: return Plant.new_of(species, at)
	for kind: Items.Kind in Items.Kind.values():
		all["%s to throw" % Items.key(kind)] = func(at: Vector2) -> Placement: return Pickup.new_of(Items.key(kind), at)
	return all
