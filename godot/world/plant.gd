class_name Plant
extends Placement

const REACH: Dictionary[String, float] = {bramble = 1.15, gorse = 1.0, fern = 0.75, pine = 0.9}
const HIDES: Dictionary[String, float] = {bramble = 1.0, gorse = 0.9, fern = 0.5, pine = 0.6}
const FEATHER := 1.15
const SOLID_WITHIN := 0.75

var species: String
var size := 1.0

var reach: float:
	get:
		return REACH[species] * size * FEATHER


static func new_of(name: String, target: Vector2) -> Plant:
	var plant := Plant.new()
	plant.species = name
	plant.move_to(target)
	return plant


func kind() -> Kind:
	return Kind.PLANT


func read(written: Dictionary) -> void:
	super(written)
	species = written.species
	size = written.size


func write() -> Dictionary:
	var written := super()
	written.species = species
	written.size = snappedf(size, 0.001)
	return written


func density(px: float, pz: float) -> float:
	var full := REACH[species] * size
	var away := Vector2(px - x, pz - z).length()
	return HIDES[species] * (1.0 - smoothstep(full * SOLID_WITHIN, full * FEATHER, away))
