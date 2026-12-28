class_name LevelStore

const SHIPPED := "res://levels"
const EDITED := "user://levels"
const SECTIONS: Dictionary[String, Placement.Kind] = {
	guards = Placement.Kind.GUARD,
	checkpoints = Placement.Kind.CHECKPOINT,
	places = Placement.Kind.PLACE,
	pickups = Placement.Kind.PICKUP,
	props = Placement.Kind.PROP,
	plants = Placement.Kind.PLANT,
}


static func load_level(id: String) -> Level:
	var written: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(_newest(id)))
	assert(written != null, "The level file for %s cannot be read" % id)
	var terrain: TerrainMap = load("%s/%s.terrain.res" % [SHIPPED, id])
	return read(id, written, terrain)


static func read(id: String, written: Dictionary, terrain: TerrainMap) -> Level:
	var level := Level.new()
	level.id = id
	level.code = written.code
	level.name = written.name
	level.length = written.length
	var towards: Array[float] = []
	towards.assign(written.sun as Array)
	level.sun = Vector3(towards[0], towards[1], towards[2]).normalized()
	var contents: Array[Placement] = []
	for section in SECTIONS:
		var rows: Array = written[section]
		for row: Dictionary in rows:
			contents.append(blank(SECTIONS[section], row))
	level.open(terrain, contents)
	return level


static func blank(kind: Placement.Kind, written: Dictionary) -> Placement:
	var made: Placement
	match kind:
		Placement.Kind.GUARD:
			made = GuardPost.new()
		Placement.Kind.CHECKPOINT:
			made = Checkpoint.new()
		Placement.Kind.PLACE:
			made = Place.new()
		Placement.Kind.PICKUP:
			made = Pickup.new()
		Placement.Kind.PROP:
			made = Prop.new()
		Placement.Kind.PLANT:
			made = Plant.new()
	made.read(written)
	return made


static func save_level(level: Level) -> Error:
	var folder := _writable()
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(folder))
	var path := "%s/%s.json" % [folder, level.id]
	var fresh := path + ".new"
	var file := FileAccess.open(fresh, FileAccess.WRITE)
	if not file:
		return FileAccess.get_open_error()
	file.store_string(text(level))
	file.close()
	return DirAccess.rename_absolute(ProjectSettings.globalize_path(fresh), ProjectSettings.globalize_path(path))


static func text(level: Level) -> String:
	var lines := PackedStringArray()
	lines.append('\t"code": %s' % JSON.stringify(level.code))
	lines.append('\t"name": %s' % JSON.stringify(level.name))
	lines.append('\t"length": %d' % level.length)
	lines.append('\t"sun": %s' % JSON.stringify([level.sun.x, level.sun.y, level.sun.z]))
	var by_kind: Dictionary[Placement.Kind, PackedStringArray] = {}
	for placed in level.everything():
		var rows: PackedStringArray = by_kind.get_or_add(placed.kind(), PackedStringArray())
		rows.append("\t\t" + JSON.stringify(placed.write(), "", false))
		by_kind[placed.kind()] = rows
	for section in SECTIONS:
		var rows: PackedStringArray = by_kind.get(SECTIONS[section], PackedStringArray())
		lines.append('\t"%s": [\n%s\n\t]' % [section, ",\n".join(rows)])
	return "{\n%s\n}\n" % ",\n".join(lines)


static func _writable() -> String:
	return SHIPPED if OS.has_feature("editor") else EDITED


static func _newest(id: String) -> String:
	var path := "%s/%s.json" % [_writable(), id]
	return path if FileAccess.file_exists(path) else "%s/%s.json" % [SHIPPED, id]
