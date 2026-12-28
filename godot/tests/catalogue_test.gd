extends TestCase


func test_everything_that_can_be_placed_can_be_drawn() -> void:
	for look in PropKind.names():
		var prop := Prop.new_of(look, Vector2.ZERO)
		prop.id = look
		if not Planting.grows(prop):
			check(PropMeshes.of(prop).get_surface_count() > 0, "%s has a shape" % look)


func test_every_item_looks_and_sounds_like_something() -> void:
	for kind: Items.Kind in Items.Kind.values():
		same(Items.kind_of(Items.key(kind)), kind, "its name in a level file")
		check(ItemModels.MESHES[kind] != null and Pictures.ITEMS[kind] != null, "%s has a model and a picture" % Items.NAMES[kind])
		check(Sound.NAMES.has(Sound.BY_ITEM[kind]), "%s has a sound" % Items.NAMES[kind])


func test_every_uniform_keeps_its_name_in_a_level_file() -> void:
	for id: Uniforms.Id in Uniforms.Id.values():
		same(Uniforms.id_of(Uniforms.key(id)), id, Uniforms.NAMES[id])


func test_every_surface_has_a_footstep() -> void:
	for surface: Surface.Kind in Surface.Kind.values():
		check(Sound.NAMES.has(Sound.BY_SURFACE[surface]), "surface %d" % surface)
