class_name Scout
extends Character

const SHEEP_GIRTH := 1.1

var _clothing: Clothing
var _sheep := SheepSuit.new()
var _items: Array[MeshInstance3D] = []


func _init(wears: Uniforms.Id) -> void:
	super(preload("res://play/models/scout.res"), preload("res://play/models/scout_far.res"))
	_clothing = Clothing.new(material, wears)
	add_child(_sheep)
	for kind: Items.Kind in Items.Kind.values():
		var item := ItemModels.of(kind)
		item.hide()
		_items.append(item)
		add_child(item)


func dress(uniform: Uniforms.Id) -> void:
	_clothing.dress(uniform)


func change(uniform: Uniforms.Id) -> void:
	_clothing.change(uniform)


func act(sim: Sim, trail: Trail, rig: CameraRig, footing: Footing, dt: float) -> void:
	var in_hand := sim.throwing.in_hand()
	hold(_items[in_hand] if in_hand >= 0 else null)
	update(Posture.new().of_player(sim, trail, rig.yaw, rig.pitch), footing, dt)
	_sheep.update(sim.disguise, solver.bones, trail.gait, sim.player.speed(), dt)


func change_clothes(dt: float) -> void:
	_clothing.update(dt)


func girth(sim: Sim, trail: Trail) -> float:
	return SHEEP_GIRTH if sim.disguise.worn else lerpf(0.5, 0.85, trail.lowness * 0.5)
