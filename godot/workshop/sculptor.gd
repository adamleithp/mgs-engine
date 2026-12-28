class_name Sculptor
extends RefCounted

const LAYERING := 1e-5
const SOFTNESS := 0.02
const HELD_BY := 4
const CLOTH_ROUGHNESS := 0.88

var _lumps: Array[Lump] = []
var _boxes: Array[AABB] = []
var _arrays := MeshParts.new()


func _init(lumps: Array[Lump], grain: float) -> void:
	var clay := Clay.new(grain)
	for lump in lumps:
		clay.add(lump)
		if not lump.carves:
			_lumps.append(lump)
			_boxes.append(lump.bounds())
	clay.flatten_soles()
	clay.harden()
	_dress(clay)


func add_eyes() -> Sculptor:
	var eye := SphereMesh.new()
	eye.radius = 0.0095
	eye.height = 0.019
	eye.radial_segments = 10
	eye.rings = 5
	for side: float in [-1.0, 1.0]:
		var at := Transform3D(Basis.from_scale(Vector3(1.35, 0.8, 0.7)), Vector3(side * 0.031, 1.669, 0.105))
		_arrays.add_rigid(eye, at, Rig.Bone.HEAD, Color("17130f"), 0.35)
	return self


func add_goggles() -> Sculptor:
	var rim := TorusMesh.new()
	rim.inner_radius = 0.02
	rim.outer_radius = 0.034
	rim.rings = 20
	rim.ring_segments = 8
	var lens := CylinderMesh.new()
	lens.top_radius = 0.026
	lens.bottom_radius = 0.026
	lens.height = 0.004
	lens.radial_segments = 20
	lens.rings = 0
	var tilted := Basis(Vector3.RIGHT, PI * 0.5 - 0.62)
	for side: float in [-1.0, 1.0]:
		_arrays.add_rigid(rim, Transform3D(tilted, Vector3(side * 0.035, 1.753, 0.08)), Rig.Bone.HEAD, Color("4a3b28"), 0.5)
		_arrays.add_rigid(lens, Transform3D(tilted, Vector3(side * 0.035, 1.754, 0.082)), Rig.Bone.HEAD, Color("0e1a1c"), 0.08)
	return self


func finish() -> ArrayMesh:
	return _arrays.finish()


func _dress(clay: Clay) -> void:
	_arrays.add_triangles(clay.points, clay.triangles)
	for point in clay.points:
		var lump := _outermost(point)
		_arrays.paint(lump.colour, lump.is_cloth, CLOTH_ROUGHNESS)
		if lump.bone == Rig.FREE:
			_hang(point)
		else:
			_arrays.hold_with([lump.bone], [1.0])


func _outermost(point: Vector3) -> Lump:
	var best := _lumps[0]
	var nearest := INF
	for i in range(_lumps.size() - 1, -1, -1):
		var box := _boxes[i]
		var outside := (box.position - point).max(point - box.end)
		if maxf(outside.x, maxf(outside.y, outside.z)) - i * LAYERING > nearest:
			continue
		var distance := _lumps[i].distance(point) - i * LAYERING
		if distance < nearest:
			best = _lumps[i]
			nearest = distance
	return best


func _hang(point: Vector3) -> void:
	var near: Array[Vector2] = []
	for bone: Rig.Bone in Rig.Bone.COUNT:
		if Rig.side_of(bone) * point.x < -0.005:
			continue
		near.append(Vector2(_distance_to_bone(bone, point), bone))
	near.sort()
	var bones: Array[int] = []
	var weights: Array[float] = []
	var sum := 0.0
	for held: Vector2 in near.slice(0, HELD_BY):
		var weight := exp((near[0].x - held.x) / SOFTNESS)
		bones.append(int(held.y))
		weights.append(weight)
		sum += weight
	for i in weights.size():
		weights[i] /= sum
	_arrays.hold_with(bones, weights)


func _distance_to_bone(bone: Rig.Bone, point: Vector3) -> float:
	var distance := Geometry3D.get_closest_point_to_segment(point, Rig.FROM[bone], Rig.TO[bone]).distance_to(point)
	if (bone == Rig.Bone.UPPER_ARM_L or bone == Rig.Bone.UPPER_ARM_R) and absf(point.x) < 0.17:
		distance += (0.17 - absf(point.x)) * 1.2
	if (bone == Rig.Bone.THIGH_L or bone == Rig.Bone.THIGH_R) and point.y > 0.92:
		distance += (point.y - 0.92) * 0.8
	return distance
