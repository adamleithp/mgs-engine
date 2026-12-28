class_name MeshParts
extends RefCounted

const HOLDS := 4
const BIND_FORMAT := (
	Mesh.ARRAY_CUSTOM_RGB_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT
	| Mesh.ARRAY_CUSTOM_RGB_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM1_SHIFT
)

var _points := PackedVector3Array()
var _normals := PackedVector3Array()
var _colours := PackedColorArray()
var _finish := PackedVector2Array()
var _bones := PackedInt32Array()
var _weights := PackedFloat32Array()
var _triangles := PackedInt32Array()


func add_triangles(points: PackedVector3Array, triangles: PackedInt32Array) -> void:
	var normals := PackedVector3Array()
	normals.resize(points.size())
	for i in range(0, triangles.size(), 3):
		var a := points[triangles[i]]
		var outward := (points[triangles[i + 2]] - a).cross(points[triangles[i + 1]] - a)
		for corner in 3:
			normals[triangles[i + corner]] += outward
	for i in normals.size():
		normals[i] = normals[i].normalized()
	_append(points, normals, triangles)


func add_rigid(mesh: PrimitiveMesh, at: Transform3D, bone: Rig.Bone, colour: Color, roughness: float) -> void:
	var arrays := mesh.get_mesh_arrays()
	var points: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
	var normals: PackedVector3Array = arrays[Mesh.ARRAY_NORMAL]
	var upright := at.basis.inverse().transposed()
	for i in points.size():
		normals[i] = (upright * normals[i]).normalized()
		paint(colour, false, roughness)
		hold_with([bone], [1.0])
	_append(at * points, normals, arrays[Mesh.ARRAY_INDEX] as PackedInt32Array)


func paint(colour: Color, is_cloth: bool, roughness: float) -> void:
	_colours.append(Color(colour, 1.0 if is_cloth else 0.0))
	_finish.append(Vector2(roughness, 0.0))


func hold_with(bones: Array[int], weights: Array[float]) -> void:
	for i in HOLDS:
		_bones.append(bones[i] if i < bones.size() else 0)
		_weights.append(weights[i] if i < weights.size() else 0.0)


func finish() -> ArrayMesh:
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = _points
	arrays[Mesh.ARRAY_NORMAL] = _normals
	arrays[Mesh.ARRAY_COLOR] = _colours
	arrays[Mesh.ARRAY_TEX_UV] = _finish
	arrays[Mesh.ARRAY_BONES] = _bones
	arrays[Mesh.ARRAY_WEIGHTS] = _weights
	arrays[Mesh.ARRAY_INDEX] = _triangles
	arrays[Mesh.ARRAY_CUSTOM0] = _flattened(_points)
	arrays[Mesh.ARRAY_CUSTOM1] = _flattened(_normals)
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays, [], {}, BIND_FORMAT)
	return mesh


func _append(points: PackedVector3Array, normals: PackedVector3Array, triangles: PackedInt32Array) -> void:
	var first := _points.size()
	_points.append_array(points)
	_normals.append_array(normals)
	for corner in triangles:
		_triangles.append(first + corner)


static func _flattened(vectors: PackedVector3Array) -> PackedFloat32Array:
	return vectors.to_byte_array().to_float32_array()
