class_name LevelBodies
extends RefCounted

const FENCE_INSET := 2.0
const FENCE_HEIGHT := 60.0
const PIPE_STAVES := 12
const STAVE_OVERLAP := 0.02

var _physics: PhysicsWorld
var _level: Level
var _bodies: Dictionary[String, Array] = {}


func _init(physics: PhysicsWorld, level: Level) -> void:
	_physics = physics
	_level = level
	physics.add_terrain(level.terrain.heights, level.terrain.cells + 1)
	for prop in level.props:
		put(prop)
	var at := level.half_size - FENCE_INSET
	for side: Vector3 in [Vector3.LEFT, Vector3.RIGHT, Vector3.FORWARD, Vector3.BACK]:
		var across := Vector3(absf(side.z), 0.0, absf(side.x)) * level.half_size
		physics.add_fence(across + side.abs() + Vector3.UP * FENCE_HEIGHT, side * at)


func put(prop: Prop) -> void:
	take(prop)
	var at := prop.placed(_level)
	var bodies: Array[RID] = []
	if prop.made_as.form == PropKind.Form.LYING:
		at.basis *= Basis(Vector3.BACK, PI / 2.0)
	for shape in _shapes(prop):
		bodies.append(_physics.add_solid(shape, at, prop.made_as.surface, not prop.is_slender))
	_bodies[prop.id] = bodies


func take(prop: Prop) -> void:
	var bodies: Array = _bodies.get(prop.id, [])
	for body: RID in bodies:
		_physics.remove(body)
	_bodies.erase(prop.id)


func _shapes(prop: Prop) -> Array[Shape3D]:
	var size := prop.size
	match prop.made_as.form:
		PropKind.Form.BOX:
			var box := BoxShape3D.new()
			box.size = size
			return [box]
		PropKind.Form.UPRIGHT:
			return [_cylinder(size.x * 0.5, size.y)]
		PropKind.Form.LYING:
			return [_cylinder(size.y * 0.5, size.x)]
		PropKind.Form.ROCK:
			return [_hull(RockShape.points(prop))]
	return _staves(size)


func _cylinder(radius: float, length: float) -> CylinderShape3D:
	var shape := CylinderShape3D.new()
	shape.radius = radius
	shape.height = length
	return shape


func _hull(points: PackedVector3Array) -> ConvexPolygonShape3D:
	var shape := ConvexPolygonShape3D.new()
	shape.points = points
	return shape


func _staves(size: Vector3) -> Array[Shape3D]:
	var staves: Array[Shape3D] = []
	var outer := size.y * 0.5
	for stave in PIPE_STAVES:
		var points := PackedVector3Array()
		for edge: float in [stave, stave + 1.0 + STAVE_OVERLAP]:
			var angle := edge / PIPE_STAVES * TAU
			for radius: float in [outer, outer - PropKind.PIPE_WALL]:
				for end: float in [-0.5, 0.5]:
					points.append(Vector3(end * size.x, sin(angle) * radius, cos(angle) * radius))
		staves.append(_hull(points))
	return staves
