class_name StationProps

const MAST_HEIGHT := 25.0
const MAST_STOREYS := 11
const MAST_FOOT := 2.4
const MAST_WIDE := 2.1
const MAST_NARROW := 0.28
const CAB := 1.75


static func wall(kit: PropKit) -> void:
	var size := kit.size
	var along_x := size.x > size.z
	var long := maxf(size.x, size.z)
	kit.box("concrete", size)
	if size.y > 1.4:
		var lip := Vector3(0.0, 0.0, 0.12) if along_x else Vector3(0.12, 0.0, 0.0)
		kit.box("dark_concrete", Vector3(size.x, 0.12, size.z) + lip, Vector3(0.0, kit.half.y - 0.05, 0.0))
	if size.y > 1.4 and size.y < 3.2:
		var along := -long * 0.5 + 1.8
		while along < long * 0.5 - 0.5:
			if along_x:
				kit.box("concrete", Vector3(0.3, size.y - 0.05, size.z + 0.14), Vector3(along, -0.03, 0.0))
			else:
				kit.box("concrete", Vector3(size.x + 0.14, size.y - 0.05, 0.3), Vector3(0.0, -0.03, along))
			along += 3.6
	if size.y >= 1.7:
		return
	for i in 5:
		var rubble := 0.18 + kit.random.next() * 0.2
		var at := Vector3(kit.random.spread(long), -kit.half.y + 0.68, 0.35 + kit.random.next() * 0.5)
		kit.soft_box("concrete", Vector3.ONE * rubble, rubble * 0.2, at, Basis.from_euler(Vector3.ONE * kit.random.next() * TAU))


static func bunker(kit: PropKit) -> void:
	var size := kit.size
	var front := kit.half.z
	var floor_at := -kit.half.y
	kit.box("concrete", size)
	kit.box("dark_concrete", Vector3(size.x + 0.7, 0.28, size.z + 0.7), Vector3(0.0, kit.half.y + 0.02, 0.0))
	kit.box("steel", Vector3(1.5, 2.2, 0.12), Vector3(0.0, floor_at + 1.4, front + 0.03))
	kit.box("dark_concrete", Vector3(1.9, 0.18, 0.5), Vector3(0.0, floor_at + 2.65, front + 0.2))
	for x: float in [-3.3, 3.3]:
		kit.box("black", Vector3(1.9, 0.34, 0.08), Vector3(x, 0.45, front + 0.01))
	kit.box("lamp", Vector3.ONE * 0.12, Vector3(1.15, floor_at + 2.3, front + 0.08))
	kit.box("pale", Vector3(1.6, 0.7, 1.2), Vector3(2.4, kit.half.y + 0.5, -1.0))
	kit.rod("steel", 0.22, 0.22, 1.1, 12, Vector3(-2.6, kit.half.y + 0.65, 0.6))


static func hut(kit: PropKit) -> void:
	var size := kit.size
	var front := kit.half.z
	kit.box("green_ridged", Vector3(size.x, size.y - 0.12, size.z), Vector3(0.0, 0.06, 0.0))
	kit.box("steel", Vector3(size.x + 0.1, 0.14, size.z + 0.1), Vector3(0.0, -kit.half.y + 0.07, 0.0))
	kit.box("pale", Vector3(size.x + 0.7, 0.1, size.z + 0.8), Vector3(0.0, kit.half.y + 0.08, 0.0), Basis(Vector3.RIGHT, 0.05))
	for x: float in [-1.9, 1.9]:
		kit.box("steel", Vector3(1.15, 0.75, 0.06), Vector3(x, 0.3, front + 0.02))
		kit.box("black", Vector3(1.0, 0.6, 0.07), Vector3(x, 0.3, front + 0.03))
	kit.box("pale", Vector3(0.95, 1.95, 0.06), Vector3(0.0, -0.18, front + 0.02))


static func container(kit: PropKit) -> void:
	var size := kit.size
	kit.box("ochre_ridged" if kit.random.next() > 0.5 else "green_ridged", size)
	_posts(kit, 0.14, 0.04)
	for y in PropKit.ENDS:
		for z in PropKit.ENDS:
			kit.box("steel", Vector3(size.x, 0.12, 0.1), Vector3(0.0, y * (kit.half.y - 0.05), z * (kit.half.z - 0.03)))


static func crate(kit: PropKit) -> void:
	var size := kit.size
	kit.box("green", size - Vector3.ONE * 0.08)
	_posts(kit, 0.1, 0.0)
	for y in PropKit.ENDS:
		for end in PropKit.ENDS:
			kit.box("steel", Vector3(size.x, 0.09, 0.1), Vector3(0.0, y * (kit.half.y - 0.045), end * (kit.half.z - 0.05)))
			kit.box("steel", Vector3(0.1, 0.09, size.z), Vector3(end * (kit.half.x - 0.05), y * (kit.half.y - 0.045), 0.0))


static func barrier(kit: PropKit) -> void:
	var foot := PrismMesh.new()
	foot.size = Vector3(kit.size.z, kit.size.y * 0.75, kit.size.x)
	kit.box("concrete", Vector3(kit.size.x, 0.25, kit.size.z), Vector3(0.0, -kit.half.y + 0.125, 0.0))
	kit.add("concrete", foot, Transform3D(Basis(Vector3.UP, PI / 2.0), Vector3(0.0, -kit.half.y + 0.2 + foot.size.y * 0.5, 0.0)))
	kit.box("concrete", Vector3(kit.size.x, kit.size.y - 0.2, 0.22), Vector3(0.0, 0.1, 0.0))
	for x: float in [-0.7, 0.7]:
		kit.box("ochre", Vector3(0.34, 0.1, 0.24), Vector3(x, kit.half.y - 0.14, 0.0))


static func truck(kit: PropKit) -> void:
	var base := -kit.half.y
	var size := kit.size
	kit.box("black", Vector3(size.x, 0.16, 0.9), Vector3(0.0, base + 0.08, 0.0))
	_truck_cab(kit, base)
	_truck_bed(kit, base)
	for x: float in [kit.half.x - 0.85, -kit.half.x + 0.75, -kit.half.x + 1.75]:
		for z in PropKit.ENDS:
			kit.rod("rubber", 0.47, 0.47, 0.28, 22, Vector3(x, base - 0.3, z * (kit.half.z - 0.16)), Basis(Vector3.RIGHT, PI / 2.0))
			kit.rod("steel", 0.2, 0.2, 0.3, 14, Vector3(x, base - 0.3, z * (kit.half.z - 0.15)), Basis(Vector3.RIGHT, PI / 2.0))


static func _truck_cab(kit: PropKit, base: float) -> void:
	var x := kit.half.x - CAB * 0.5
	var wide := kit.size.z
	kit.soft_box("green", Vector3(CAB, 0.8, wide), 0.09, Vector3(x, base + 0.52, 0.0))
	kit.soft_box("green", Vector3(CAB * 0.72, 0.72, wide * 0.94), 0.1, Vector3(x - 0.2, base + 1.18, 0.0))
	kit.box("black", Vector3(0.03, 0.46, wide * 0.8), Vector3(x - 0.197 + CAB * 0.36, base + 1.2, 0.0))
	for z in PropKit.ENDS:
		kit.box("black", Vector3(0.8, 0.42, 0.02), Vector3(x - 0.2, base + 1.22, z * (wide * 0.47 + 0.004)))
		kit.ball("pale", 0.11, Vector3(kit.half.x - 0.01, base + 0.5, z * 0.8))


static func _truck_bed(kit: PropKit, base: float) -> void:
	var wide := kit.size.z
	var bed := kit.size.x - CAB - 0.12
	var x := -kit.half.x + bed * 0.5
	kit.box("timber", Vector3(bed, 0.1, wide), Vector3(x, base + 0.25, 0.0))
	for z in PropKit.ENDS:
		for y: float in [0.45, 0.72]:
			kit.box("green", Vector3(bed, 0.2, 0.05), Vector3(x, base + y, z * (kit.half.z - 0.025)))
	for end in PropKit.ENDS:
		kit.box("green", Vector3(0.05, 0.55, wide), Vector3(x + end * (bed * 0.5 - 0.025), base + 0.55, 0.0))
	kit.rod("canvas", wide * 0.5, wide * 0.5, bed, 20, Vector3(x, base + 0.8, 0.0), Basis.from_scale(Vector3(1.0, 0.62, 1.0)) * PropKit.SIDEWAYS)


static func generator(kit: PropKit) -> void:
	var size := kit.size
	kit.box("ochre", Vector3(size.x, size.y - 0.2, size.z), Vector3(0.0, 0.1, 0.0))
	kit.box("steel", Vector3(size.x + 0.08, 0.14, size.z + 0.08), Vector3(0.0, -kit.half.y + 0.07, 0.0))
	for i in 7:
		kit.box("black", Vector3(0.03, 0.045, size.z * 0.6), Vector3(kit.half.x + 0.004, -0.15 + i * 0.085, 0.0))
	kit.rod("rust", 0.05, 0.05, 0.5, 10, Vector3(-0.25, kit.half.y + 0.2, 0.5))


static func awning(kit: PropKit) -> void:
	kit.box("rust", kit.size)


static func terminal(kit: PropKit) -> void:
	var size := kit.size
	var back := -kit.half.z
	kit.box("pale", size)
	kit.box("black", Vector3(size.x - 0.2, 0.5, 0.04), Vector3(0.0, 0.32, back - 0.01))
	kit.box("screen", Vector3(size.x - 0.32, 0.38, 0.04), Vector3(0.0, 0.32, back - 0.02))
	kit.box("steel", Vector3(size.x - 0.2, 0.06, 0.28), Vector3(0.0, -0.02, back - 0.12))


static func barrel(kit: PropKit) -> void:
	var paints: Array[String] = ["green", "ochre", "rust"]
	var paint := paints[int(kit.random.next() * paints.size())]
	var radius := kit.half.x
	kit.rod(paint, radius, radius, kit.size.y, 18)
	for y: float in [-0.98, -0.33, 0.33, 0.98]:
		kit.rod(paint, radius + 0.014, radius + 0.014, 0.035, 18, Vector3(0.0, y * kit.half.y, 0.0))
	kit.rod("steel", radius - 0.03, radius - 0.03, 0.01, 18, Vector3(0.0, kit.half.y + 0.003, 0.0))


static func lamppost(kit: PropKit) -> void:
	kit.rod("steel", kit.half.x * 0.7, kit.half.x, kit.size.y, 10)
	kit.box("steel", Vector3(0.9, 0.06, 0.08), Vector3(0.4, kit.half.y, 0.0))
	kit.box("pale", Vector3(0.42, 0.08, 0.2), Vector3(0.75, kit.half.y - 0.04, 0.0))


static func block(kit: PropKit) -> void:
	kit.box("dark_concrete" if kit.prop.made_as.surface == Surface.Kind.CONCRETE else "steel", kit.size)


static func platform(kit: PropKit) -> void:
	block(kit)
	for storey in MAST_STOREYS:
		for corner in 4:
			kit.strut("steel", _mast_joint(storey, corner), _mast_joint(storey + 1, corner), 0.065)
			kit.strut("steel", _mast_joint(storey + 1, corner), _mast_joint(storey + 1, corner + 1), 0.035)
			if storey > 0:
				kit.strut("steel", _mast_joint(storey, corner), _mast_joint(storey + 1, corner + 1), 0.028)
	kit.strut("steel", Vector3.UP * MAST_HEIGHT, Vector3.UP * (MAST_HEIGHT + 4.0), 0.04)
	for dish: Vector2 in [Vector2(15.0, 0.6), Vector2(18.5, 3.3)]:
		var out := Vector3(sin(dish.y), 0.0, cos(dish.y))
		kit.rod("pale", 0.85, 0.2, 0.35, 20, out * 0.9 + Vector3.UP * dish.x, Basis(Quaternion(Vector3.UP, out)))
	kit.ball("lamp", 0.16, Vector3.UP * (MAST_HEIGHT + 4.0))


static func _mast_joint(storey: int, corner: int) -> Vector3:
	var reach := lerpf(MAST_WIDE, MAST_NARROW, float(storey) / MAST_STOREYS)
	var up := 0.0 if storey == 0 else MAST_FOOT + (storey - 1) * (MAST_HEIGHT - MAST_FOOT) / (MAST_STOREYS - 1)
	var turn := corner % 4
	return Vector3(reach if turn < 2 else -reach, up, reach if turn == 0 or turn == 3 else -reach)


static func _posts(kit: PropKit, thickness: float, taller: float) -> void:
	for x in PropKit.ENDS:
		for z in PropKit.ENDS:
			kit.box("steel", Vector3(thickness, kit.size.y + taller, thickness), Vector3(x * (kit.half.x - 0.05), 0.0, z * (kit.half.z - 0.05)))
