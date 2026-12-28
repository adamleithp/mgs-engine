class_name Level
extends RefCounted

signal changed(placed: Placement)
signal added(placed: Placement)
signal removed(placed: Placement)

const PLANT_CELL := 2.0
const PROP_CELL := 4.0
const REEDS_HIDE := 0.85
const NAV_MARGIN := 1.6
const PREFIXES: Dictionary[Placement.Kind, String] = {
	Placement.Kind.PLACE: "place",
	Placement.Kind.CHECKPOINT: "checkpoint",
	Placement.Kind.GUARD: "guard",
}

var id: String
var code: String
var name: String
var length: int
var sun: Vector3
var terrain: TerrainMap
var nav: NavMap

var props: Array[Prop] = []
var plants: Array[Plant] = []
var pickups: Array[Pickup] = []
var places: Array[Place] = []
var checkpoints: Array[Checkpoint] = []
var guards: Array[GuardPost] = []

var half_size: float:
	get:
		return terrain.half_size
var spawn: Checkpoint:
	get:
		return find(Checkpoint.START) as Checkpoint
var goal: Vector2:
	get:
		return (find(Place.GOAL) as Place).at
var goal_radius: float:
	get:
		return (find(Place.GOAL) as Place).radius

var _by_id: Dictionary[String, Placement] = {}
var _props_near := SpatialHash.new(PROP_CELL)
var _plants_near := SpatialHash.new(PLANT_CELL)
var _floors: Array[Prop] = []


func open(shape: TerrainMap, contents: Array[Placement]) -> void:
	terrain = shape
	for placed in contents:
		_shelve(placed)
		_index(placed)
	nav = NavMap.new(self)
	_plan_rounds()


func height(x: float, z: float) -> float:
	return terrain.height(x, z)


func slope(x: float, z: float) -> float:
	return terrain.slope(x, z)


func stand_height(x: float, z: float) -> float:
	var highest := terrain.height(x, z)
	for prop in _floors:
		if prop.covers(x, z, 0.0):
			highest = maxf(highest, terrain.height(prop.x, prop.z) + prop.top)
	return highest


func standing_at(at: Vector2) -> Vector3:
	return Vector3(at.x, stand_height(at.x, at.y), at.y)


func surface_at(x: float, z: float) -> Surface.Kind:
	return terrain.surface(x, z)


func foliage(x: float, z: float) -> float:
	var tall := terrain.cover(TerrainMap.Cover.TALL_GRASS, x, z)
	var density := maxf(tall, terrain.cover(TerrainMap.Cover.REEDS, x, z) * REEDS_HIDE)
	for plant: Plant in _plants_near.around(x, z):
		density = maxf(density, plant.density(x, z))
	return density


func canopies() -> Array[Canopy]:
	var all: Array[Canopy] = []
	for prop in props:
		if prop.made_as.role == PropKind.Role.TREE:
			all.append(Canopy.over(prop, height(prop.x, prop.z)))
	return all


func props_around(x: float, z: float) -> Array[Placement]:
	return _props_near.around(x, z)


func plant_at(at: Vector2) -> Plant:
	var best: Plant = null
	for plant: Plant in _plants_near.around(at.x, at.y):
		var away := plant.at.distance_to(at)
		if away < plant.reach and (not best or away < best.at.distance_to(at)):
			best = plant
	return best


func find(wanted: String) -> Placement:
	return _by_id.get(wanted)


func place_near(at: Vector2) -> Place:
	var best: Place = null
	for place in places:
		if not best or place.at.distance_squared_to(at) < best.at.distance_squared_to(at):
			best = place
	return best


func unused_id(placed: Placement) -> String:
	var prefix := _prefix(placed)
	var number := 1
	while _by_id.has("%s-%d" % [prefix, number]):
		number += 1
	return "%s-%d" % [prefix, number]


func shelf(kind: Placement.Kind) -> Array:
	match kind:
		Placement.Kind.PROP:
			return props
		Placement.Kind.PLANT:
			return plants
		Placement.Kind.PICKUP:
			return pickups
		Placement.Kind.PLACE:
			return places
		Placement.Kind.CHECKPOINT:
			return checkpoints
	return guards


func add(placed: Placement, order := -1) -> void:
	_shelve(placed, order)
	_index(placed)
	_settle(placed, _ground_of(placed))
	added.emit(placed)


func remove(placed: Placement) -> void:
	_by_id.erase(placed.id)
	shelf(placed.kind()).erase(placed)
	_forget(placed)
	_settle(placed, _ground_of(placed))
	removed.emit(placed)


func rewrite(placed: Placement, written: Dictionary) -> void:
	var before := _ground_of(placed)
	placed.read(written)
	_index(placed)
	_settle(placed, before.merge(_ground_of(placed)))
	changed.emit(placed)


func _shelve(placed: Placement, order := -1) -> void:
	assert(not _by_id.has(placed.id), "Two things are both called %s" % placed.id)
	_by_id[placed.id] = placed
	var others := shelf(placed.kind())
	others.insert(others.size() if order < 0 else order, placed)


func _plan_rounds() -> void:
	for guard in guards:
		guard.plan(self)


func _settle(placed: Placement, disturbed: Rect2) -> void:
	match placed.kind():
		Placement.Kind.PROP:
			if nav.refresh(disturbed.grow(NAV_MARGIN)) or (placed as Prop).made_as.role == PropKind.Role.FLOOR:
				_plan_rounds()
		Placement.Kind.GUARD:
			(placed as GuardPost).plan(self)


func _ground_of(placed: Placement) -> Rect2:
	var prop := placed as Prop
	return Rect2(placed.at, Vector2.ZERO).grow(prop.reach() if prop else 0.0)


func _index(placed: Placement) -> void:
	var prop := placed as Prop
	var plant := placed as Plant
	if plant:
		_plants_near.put(plant, plant.reach)
	elif prop:
		_props_near.put(prop, prop.reach() + NavMap.APRON)
		if prop.made_as.role == PropKind.Role.FLOOR and not _floors.has(prop):
			_floors.append(prop)


func _forget(placed: Placement) -> void:
	_plants_near.take(placed)
	_props_near.take(placed)
	if placed is Prop:
		_floors.erase(placed)


func _prefix(placed: Placement) -> String:
	match placed.kind():
		Placement.Kind.PROP:
			return (placed as Prop).look
		Placement.Kind.PLANT:
			return (placed as Plant).species
		Placement.Kind.PICKUP:
			return "%s-pickup" % (placed as Pickup).item
	return PREFIXES[placed.kind()]
