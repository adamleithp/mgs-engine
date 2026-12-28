class_name PhysicsWorld
extends RefCounted

const SCENERY := 1
const ACTOR := 2
const PLAYER := 4
const BULKY := 8
const FENCE := 16
const SOLID := SCENERY | FENCE
const STOPS_CAMERA := BULKY | FENCE

const SLIDES := 5
const NEGLIGIBLE := 1e-12
const NO_SURFACE := -1
const FLOOR := 0.68
const GROUND_SNAP := 0.35
const GROUND_TOUCH := 0.03
const SHADE_REACH := 60.0
const CLEARANCE_LIFT := 0.12
const CONTACT_MARGIN := 0.02
const LANDS_FROM := 0.5
const LANDING_ROOM := 0.1
const OVER_EVERYTHING := 50.0

var moved := Vector3.ZERO
var grounded := false
var sweep_fraction := 1.0
var sweep_normal := Vector3.ZERO

var space: RID

var _direct: PhysicsDirectSpaceState3D
var _surfaces: Dictionary[RID, int] = {}
var _shapes: Dictionary[RID, Shape3D] = {}
var _ray := PhysicsRayQueryParameters3D.new()
var _ray_result := PhysicsIntersectRayResult3D.new()
var _shape := PhysicsShapeQueryParameters3D.new()
var _cast_result := PhysicsCastMotionResult3D.new()
var _rest_result := PhysicsGetRestInfoResult3D.new()
var _overlap_result := PhysicsIntersectShapeResult3D.new()
var _motion := PhysicsTestMotionParameters3D.new()
var _motion_result := PhysicsTestMotionResult3D.new()
var _ball := SphereShape3D.new()
var _capsule := CapsuleShape3D.new()


func _init() -> void:
	space = PhysicsServer3D.space_create()
	PhysicsServer3D.space_set_active(space, true)
	_direct = PhysicsServer3D.space_get_direct_state(space)
	_overlap_result.max_intersections = 1


func _notification(what: int) -> void:
	if what != NOTIFICATION_PREDELETE:
		return
	for body in _shapes:
		PhysicsServer3D.free_rid(body)
	PhysicsServer3D.free_rid(space)


func add_solid(shape: Shape3D, at: Transform3D, surface: int, bulky := true) -> RID:
	return _add_static(shape, at, surface, SCENERY | BULKY if bulky else SCENERY)


func add_terrain(heights: PackedFloat32Array, points_across: int) -> RID:
	var ground := HeightMapShape3D.new()
	ground.map_width = points_across
	ground.map_depth = points_across
	ground.map_data = heights
	return _add_static(ground, Transform3D.IDENTITY, NO_SURFACE, SCENERY | BULKY)


func add_fence(half_extents: Vector3, at: Vector3) -> RID:
	var box := BoxShape3D.new()
	box.size = half_extents * 2.0
	return _add_static(box, Transform3D(Basis.IDENTITY, at), NO_SURFACE, FENCE)


func add_actor(height: float, radius: float) -> RID:
	return _add_static(_capsule_of(height, radius), Transform3D.IDENTITY, NO_SURFACE, ACTOR)


func add_player(height: float, radius: float) -> RID:
	var body := _add_static(_capsule_of(height, radius), Transform3D.IDENTITY, NO_SURFACE, PLAYER)
	PhysicsServer3D.body_set_mode(body, PhysicsServer3D.BODY_MODE_KINEMATIC)
	PhysicsServer3D.body_set_collision_mask(body, SOLID | ACTOR)
	return body


func place(body: RID, centre: Vector3) -> void:
	PhysicsServer3D.body_set_state(body, PhysicsServer3D.BODY_STATE_TRANSFORM, Transform3D(Basis.IDENTITY, centre))


func set_present(actor: RID, present: bool) -> void:
	PhysicsServer3D.body_set_collision_layer(actor, ACTOR if present else 0)


func remove(body: RID) -> void:
	PhysicsServer3D.free_rid(body)
	_shapes.erase(body)
	_surfaces.erase(body)


func move(body: RID, centre: Vector3, delta: Vector3, snap: bool) -> void:
	var at := centre
	var left := delta
	grounded = false
	for i in SLIDES:
		if left.length_squared() < NEGLIGIBLE:
			break
		var hit := _push(body, at, left)
		at += _motion_result.get_travel()
		if not hit:
			break
		var normal := _motion_result.get_collision_normal()
		if normal.y >= FLOOR:
			grounded = true
		elif normal.y > 0.0 and left.y <= 0.0:
			normal = Vector3(normal.x, 0.0, normal.z).normalized()
		left = _motion_result.get_remainder().slide(normal)
		if left.dot(delta) <= 0.0:
			break
	if snap or delta.y <= 0.0:
		_settle(body, at, snap)
	else:
		moved = at
	moved -= centre
	var resting := grounded and delta.x == 0.0 and delta.z == 0.0
	if resting:
		moved = Vector3(0.0, moved.y, 0.0)


func _settle(body: RID, at: Vector3, snap: bool) -> void:
	moved = at
	if _finds_floor(body, at, GROUND_TOUCH) or (snap and _finds_floor(body, at, GROUND_SNAP)):
		grounded = true
		if snap:
			moved.y += _motion_result.get_travel().y


func _finds_floor(body: RID, at: Vector3, reach: float) -> bool:
	return _push(body, at, Vector3.DOWN * reach) and _motion_result.get_collision_normal().y >= FLOOR


func _push(body: RID, from: Vector3, motion: Vector3) -> bool:
	_motion.from = Transform3D(Basis.IDENTITY, from)
	_motion.motion = motion
	return PhysicsServer3D.body_test_motion(body, _motion, _motion_result)


func ray(from: Vector3, direction: Vector3, reach: float, mask := SOLID) -> RayHit:
	_ray.from = from
	_ray.to = from + direction * reach
	_ray.collision_mask = mask
	_ray.hit_from_inside = false
	if not _direct.intersect_ray_into(_ray, _ray_result):
		return null
	var point := _ray_result.position
	return RayHit.new(point, _ray_result.normal, from.distance_to(point), _surfaces[_ray_result.collider_rid])


func blocked(from: Vector3, to: Vector3, mask := SOLID) -> bool:
	_ray.from = from
	_ray.to = to
	_ray.collision_mask = mask
	_ray.hit_from_inside = true
	return _direct.intersect_ray_into(_ray, _ray_result)


func shaded(from: Vector3, sun: Vector3) -> bool:
	return blocked(from, from + sun * SHADE_REACH, SCENERY)


func ground(at: Vector3, reach := 60.0) -> RayHit:
	return ray(at, Vector3.DOWN, reach)


func landing(standing: Vector3) -> RayHit:
	var from := standing + Vector3.UP * LANDS_FROM
	return ground(from if sphere_clear(from, LANDING_ROOM) else standing + Vector3.UP * OVER_EVERYTHING)


func sphere_clear(at: Vector3, radius: float) -> bool:
	_ball.radius = radius
	return _clear(_ball, at)


func body_clear(feet: Vector3, height: float, radius: float) -> bool:
	_capsule.radius = radius - 0.04
	_capsule.height = maxf(height - CLEARANCE_LIFT, _capsule.radius * 2.0)
	return _clear(_capsule, feet + Vector3.UP * (CLEARANCE_LIFT + _capsule.height * 0.5))


func _clear(shape: Shape3D, at: Vector3) -> bool:
	_aim(shape, at, SOLID)
	return not _direct.intersect_shape_into(_shape, _overlap_result)


func sweep_sphere(from: Vector3, radius: float, motion: Vector3, mask := SOLID) -> bool:
	_ball.radius = radius
	_aim(_ball, from, mask)
	_shape.motion = motion
	sweep_fraction = 1.0
	_direct.cast_motion_into(_shape, _cast_result)
	if _cast_result.unsafe_fraction >= 1.0:
		return false
	_shape.transform.origin = from + motion * _cast_result.unsafe_fraction
	_shape.motion = Vector3.ZERO
	sweep_fraction = _cast_result.safe_fraction
	sweep_normal = _rest_result.normal if _touches() else -motion.normalized()
	return true


func _touches() -> bool:
	if _direct.get_rest_info_into(_shape, _rest_result):
		return true
	_shape.margin = CONTACT_MARGIN
	var found := _direct.get_rest_info_into(_shape, _rest_result)
	_shape.margin = 0.0
	return found


func _aim(shape: Shape3D, at: Vector3, mask: int) -> void:
	_shape.shape_rid = shape.get_rid()
	_shape.transform = Transform3D(Basis.IDENTITY, at)
	_shape.motion = Vector3.ZERO
	_shape.collision_mask = mask


func _add_static(shape: Shape3D, at: Transform3D, surface: int, layer: int) -> RID:
	var body := PhysicsServer3D.body_create()
	PhysicsServer3D.body_set_mode(body, PhysicsServer3D.BODY_MODE_STATIC)
	PhysicsServer3D.body_add_shape(body, shape.get_rid())
	PhysicsServer3D.body_set_state(body, PhysicsServer3D.BODY_STATE_TRANSFORM, at)
	PhysicsServer3D.body_set_collision_layer(body, layer)
	PhysicsServer3D.body_set_collision_mask(body, 0)
	PhysicsServer3D.body_set_space(body, space)
	_shapes[body] = shape
	_surfaces[body] = surface
	return body


static func _capsule_of(height: float, radius: float) -> CapsuleShape3D:
	var shape := CapsuleShape3D.new()
	shape.radius = radius
	shape.height = maxf(height, radius * 2.0)
	return shape
