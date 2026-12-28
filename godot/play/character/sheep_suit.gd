class_name SheepSuit
extends Node3D

const PUT_ON := 0.45
const TAKE_OFF := 0.22
const NOD := 0.55
const MASK_AT := Vector3(0.0, 0.02, 0.17)

var _fleece := MeshInstance3D.new()
var _mask := MeshInstance3D.new()
var _wobble := 0.0


func _init() -> void:
	var wool := StandardMaterial3D.new()
	wool.vertex_color_use_as_albedo = true
	wool.vertex_color_is_srgb = true
	_fleece.mesh = preload("res://play/models/fleece.res")
	_mask.mesh = preload("res://play/models/sheep_mask.res")
	for part: MeshInstance3D in [_fleece, _mask]:
		part.material_override = wool
		add_child(part)
	hide()


func update(disguise: Disguise, bones: Array[Transform3D], gait: float, speed: float, dt: float) -> void:
	var worn := minf(1.0, disguise.time / PUT_ON) if disguise.worn else 1.0 - minf(1.0, disguise.time / TAKE_OFF)
	visible = worn > 0.0
	if not visible:
		return
	var size := maxf(0.001, smoothstep(0.0, 0.7, worn) * (1.0 + sin(PI * worn) * 0.16))
	var above := Vector3.UP * (1.0 - smoothstep(0.0, 0.8, worn)) * 0.55
	_wobble = Flat.damp(_wobble, minf(1.0, speed) * sin(gait * PI * 4.0), 18.0, dt)
	var back := (bones[Rig.Bone.HIPS].origin + bones[Rig.Bone.CHEST].origin) * 0.5
	var swaying := Basis.from_euler(Vector3(0.1, 0.0, _wobble * 0.05))
	_fleece.transform = Transform3D(swaying.scaled(Vector3.ONE * size), back + above + Vector3.UP * (0.07 + _wobble * 0.012))
	var nod := sin(PI * disguise.since_bleat / NOD) if disguise.since_bleat < NOD else 0.0
	var head := bones[Rig.Bone.HEAD]
	var facing := head.basis * Basis(Vector3.RIGHT, -0.45 * nod)
	_mask.transform = Transform3D(facing.scaled(Vector3.ONE * size), head.origin + MASK_AT + above)
