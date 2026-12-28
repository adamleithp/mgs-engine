class_name GuardFigure
extends Node3D

const SHOULDERS := 0.24
const HEIGHT := 1.78

var _colour := StandardMaterial3D.new()
var _head := Node3D.new()


func _init(colour: Color) -> void:
	_colour.albedo_color = colour
	_colour.roughness = 0.7
	_colour.emission_enabled = true
	_colour.emission = colour
	_colour.emission_energy_multiplier = 0.35
	var trunk := CapsuleMesh.new()
	trunk.radius = SHOULDERS
	trunk.height = HEIGHT - 0.3
	_add(self, trunk, Vector3(0.0, trunk.height * 0.5, 0.0))
	var skull := SphereMesh.new()
	skull.radius = 0.15
	skull.height = 0.3
	_add(_head, skull, Vector3.ZERO)
	var peak := BoxMesh.new()
	peak.size = Vector3(0.12, 0.06, 0.22)
	_add(_head, peak, Vector3(0.0, 0.03, 0.18))
	_head.position.y = HEIGHT - 0.12
	add_child(_head)


func stand(pose: RoundPose) -> void:
	visible = pose.on_duty
	position = pose.position
	rotation.y = pose.facing
	_head.rotation.y = pose.look


func _add(to: Node3D, mesh: Mesh, at: Vector3) -> void:
	var part := MeshInstance3D.new()
	part.mesh = mesh
	part.position = at
	part.material_override = _colour
	to.add_child(part)
