class_name ItemModels

const MESHES: Array[Mesh] = [
	preload("res://play/models/rock.res"),
	preload("res://play/models/brick.res"),
	preload("res://play/models/bottle.res"),
	preload("res://play/models/tin.res"),
]


static func of(kind: Items.Kind) -> MeshInstance3D:
	var made := MeshInstance3D.new()
	made.mesh = MESHES[kind]
	return made


static func lies_on_its_side(kind: Items.Kind) -> bool:
	return kind == Items.Kind.BOTTLE or kind == Items.Kind.TIN
