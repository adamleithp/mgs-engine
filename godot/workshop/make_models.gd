extends SceneTree

const FAR_GRAIN := 0.034


func _init() -> void:
	_save("scout", Sculptor.new(Outfits.scout(), 0.0145).add_eyes().add_goggles().finish())
	_save("scout_far", Sculptor.new(Outfits.scout(), FAR_GRAIN).finish())
	_save("guard", Sculptor.new(Outfits.guard(), 0.0175).add_eyes().finish())
	_save("guard_far", Sculptor.new(Outfits.guard(), FAR_GRAIN).finish())
	_save("fleece", SheepTailor.fleece())
	_save("sheep_mask", SheepTailor.mask())
	_save("rock", ItemMaker.rock())
	_save("brick", ItemMaker.brick())
	_save("bottle", ItemMaker.bottle())
	_save("tin", ItemMaker.tin())
	quit()


func _save(name: String, mesh: ArrayMesh) -> void:
	ResourceSaver.save(mesh, "res://play/models/%s.res" % name, ResourceSaver.FLAG_COMPRESS)
	print("%s: %d points" % [name, mesh.surface_get_array_len(0)])
