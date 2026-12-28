class_name PropKit
extends RefCounted

const ENDS: Array[float] = [-1.0, 1.0]
const SIDEWAYS := Basis(Vector3.BACK, PI / 2.0)

var size: Vector3
var half: Vector3
var random: SeededRandom
var prop: Prop

var _parts: Dictionary[String, SurfaceTool] = {}


func _init(made_for: Prop, variant: int) -> void:
	prop = made_for
	size = prop.size
	half = size * 0.5
	random = SeededRandom.new(variant * 7919 + 17)


func add(material: String, mesh: Mesh, at := Transform3D.IDENTITY) -> void:
	if not _parts.has(material):
		var tool := SurfaceTool.new()
		tool.begin(Mesh.PRIMITIVE_TRIANGLES)
		_parts[material] = tool
	_parts[material].append_from(mesh, 0, at)


func box(material: String, extents: Vector3, at := Vector3.ZERO, turned := Basis.IDENTITY) -> void:
	var mesh := BoxMesh.new()
	mesh.size = extents
	add(material, mesh, Transform3D(turned, at))


func soft_box(material: String, extents: Vector3, bevel: float, at := Vector3.ZERO, turned := Basis.IDENTITY) -> void:
	add(material, BevelBox.mesh(extents, bevel), Transform3D(turned, at))


func rod(material: String, top: float, bottom: float, length: float, sides: int, at := Vector3.ZERO, turned := Basis.IDENTITY) -> void:
	var mesh := CylinderMesh.new()
	mesh.top_radius = top
	mesh.bottom_radius = bottom
	mesh.height = length
	mesh.radial_segments = sides
	mesh.rings = 1
	add(material, mesh, Transform3D(turned, at))


func across(material: String, radius: float, length: float, at := Vector3.ZERO, sides := 26) -> void:
	rod(material, radius, radius, length, sides, at, SIDEWAYS)


func strut(material: String, from: Vector3, to: Vector3, radius: float) -> void:
	rod(material, radius, radius, from.distance_to(to), 6, (from + to) * 0.5, Basis(Quaternion(Vector3.UP, (to - from).normalized())))


func ring(material: String, radius: float, thickness: float, at := Vector3.ZERO, turned := Basis.IDENTITY) -> void:
	var mesh := TorusMesh.new()
	mesh.inner_radius = radius - thickness
	mesh.outer_radius = radius + thickness
	mesh.rings = 24
	mesh.ring_segments = 8
	add(material, mesh, Transform3D(turned, at))


func ball(material: String, radius: float, at := Vector3.ZERO) -> void:
	var mesh := SphereMesh.new()
	mesh.radius = radius
	mesh.height = radius * 2.0
	mesh.radial_segments = 14
	mesh.rings = 7
	add(material, mesh, Transform3D(Basis.IDENTITY, at))


func finish() -> ArrayMesh:
	var mesh := ArrayMesh.new()
	for material in _parts:
		_parts[material].index()
		_parts[material].commit(mesh)
		mesh.surface_set_material(mesh.get_surface_count() - 1, PropMaterials.named(material))
	return mesh
