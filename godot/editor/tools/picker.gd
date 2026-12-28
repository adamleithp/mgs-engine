class_name Picker
extends RefCounted

const REACH := 400.0
const PROP_SKIN := 0.12

var _bench: Workbench


func _init(bench: Workbench) -> void:
	_bench = bench


func under(screen: Vector2) -> Placement:
	var from := _bench.camera.project_ray_origin(screen)
	var hit := _bench.physics.ray(from, _bench.camera.project_ray_normal(screen), REACH, PhysicsWorld.SCENERY)
	if not hit:
		return null
	if hit.surface != PhysicsWorld.NO_SURFACE:
		return _prop_at(hit.point)
	return _bench.level.plant_at(Vector2(hit.point.x, hit.point.z)) if _bench.layers.shows(Layers.Kind.TREES) else null


func _prop_at(point: Vector3) -> Prop:
	for placed in _bench.level.props_around(point.x, point.z):
		var prop := placed as Prop
		var up := point.y - _bench.level.height(prop.x, prop.z)
		if prop.covers(point.x, point.z, PROP_SKIN) and up <= prop.top + PROP_SKIN and up >= prop.bottom - PROP_SKIN:
			return prop
	return null
