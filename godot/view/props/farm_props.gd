class_name FarmProps

const PALLET := 0.145
const LOG := 0.125


static func bale(kit: PropKit) -> void:
	var radius := kit.half.y
	kit.across("straw", radius, kit.size.x)
	for end in PropKit.ENDS:
		for share: float in [0.75, 0.5, 0.25]:
			kit.across("straw", radius * share, 0.02, Vector3(end * (kit.half.x + 0.024 * (1.2 - share)), 0.0, 0.0))
	for x: float in [-0.5, 0.0, 0.5]:
		kit.across("cut_wood", radius + 0.006, 0.02, Vector3(x * kit.half.x, 0.0, 0.0))


static func reel(kit: PropKit) -> void:
	for end in PropKit.ENDS:
		kit.across("timber", kit.half.y, 0.07, Vector3(end * (kit.half.x - 0.035), 0.0, 0.0))
	kit.across("rubber", kit.half.y * 0.62, kit.size.x - 0.1)
	kit.across("steel", 0.09, kit.size.x + 0.03)


static func pallets(kit: PropKit) -> void:
	var size := kit.size
	for layer in roundi(size.y / PALLET):
		var y := -kit.half.y + 0.07 + layer * PALLET
		for i in 6:
			kit.box("timber", Vector3(0.13, 0.025, size.z), Vector3(-kit.half.x + 0.08 + i * (size.x - 0.16) / 5.0, y + 0.055, 0.0))
		for z: float in [-1.0, 0.0, 1.0]:
			kit.box("timber", Vector3(size.x, 0.09, 0.09), Vector3(0.0, y, z * (kit.half.z - 0.05)))


static func woodpile(kit: PropKit) -> void:
	var end_on := Basis(Vector3.RIGHT, PI / 2.0)
	var row := 0
	var y := -kit.half.y + LOG
	while y < kit.half.y - LOG * 0.4:
		var x := -kit.half.x + LOG + (row % 2) * LOG
		while x < kit.half.x - LOG * 0.6:
			var radius := LOG * (0.86 + kit.random.next() * 0.16)
			var at := Vector3(x, y, kit.random.spread(0.02))
			kit.rod("bark", radius, radius, kit.size.z * 0.96, 9, at, end_on)
			kit.rod("cut_wood", radius * 0.94, radius * 0.94, kit.size.z * 0.97, 9, at, end_on)
			x += LOG * 2.02
		row += 1
		y += LOG * 1.72
	for end in PropKit.ENDS:
		kit.rod("bark", 0.05, 0.05, kit.size.y + 0.25, 7, Vector3(end * (kit.half.x + 0.03), 0.1, 0.0))


static func log_wall(kit: PropKit) -> void:
	var turned := _lengthways(kit)
	var long := maxf(kit.size.x, kit.size.z)
	var y := -kit.half.y + 0.13
	while y < kit.half.y:
		var length := long + 0.3 * kit.random.next()
		kit.rod("bark", 0.13, 0.13, length, 8, turned * Vector3(kit.random.spread(0.15), y, 0.0), turned * PropKit.SIDEWAYS)
		y += 0.245


static func wattle(kit: PropKit) -> void:
	var turned := _lengthways(kit)
	var long := maxf(kit.size.x, kit.size.z)
	var thick := minf(kit.size.x, kit.size.z)
	var stakes := roundi(long / 0.5)
	for i in stakes + 1:
		var tall := kit.size.y + 0.2 + kit.random.next() * 0.12
		kit.rod("timber", 0.035, 0.045, tall, 6, turned * Vector3(-long * 0.5 + i * long / stakes, 0.06, 0.0), turned)
	var row := 0
	var y := -kit.half.y + 0.05
	while y < kit.half.y:
		for i in stakes:
			var side := 1.0 if (i + row) % 2 else -1.0
			var at := Vector3(-long * 0.5 + (i + 0.5) * long / stakes, y, side * thick * 0.3)
			kit.box("timber", Vector3(long / stakes + 0.04, 0.045, 0.03), turned * at, turned)
		row += 1
		y += 0.052


static func bridge(kit: PropKit) -> void:
	var z := -kit.half.z + 0.12
	while z < kit.half.z:
		var width := kit.size.x * (0.96 + kit.random.next() * 0.06)
		kit.box("timber", Vector3(width, 0.07, 0.22), Vector3(kit.random.spread(0.05), 0.045, z), Basis(Vector3.UP, kit.random.spread(0.04)))
		z += 0.25
	for x in PropKit.ENDS:
		kit.box("bark", Vector3(0.16, 0.16, kit.size.z), Vector3(x * 0.75, -0.06, 0.0))
		for along: float in [-1.5, 1.5]:
			kit.rod("bark", 0.09, 0.1, 2.4, 8, Vector3(x * 0.8, -1.2, along))


static func cart(kit: PropKit) -> void:
	var size := kit.size
	var floor_at := -kit.half.y
	kit.box("timber", Vector3(size.x, 0.1, size.z), Vector3(0.0, floor_at + 0.05, 0.0))
	for z in PropKit.ENDS:
		for y: float in [0.2, 0.42]:
			kit.box("timber", Vector3(size.x, 0.17, 0.05), Vector3(0.0, floor_at + y, z * (kit.half.z - 0.025)))
	for x in PropKit.ENDS:
		kit.box("timber", Vector3(0.05, 0.4, size.z), Vector3(x * (kit.half.x - 0.025), floor_at + 0.3, 0.0))
	for z in PropKit.ENDS:
		var hub := Vector3(0.3, floor_at - 0.1, z * (kit.half.z + 0.12))
		kit.ring("timber", 0.44, 0.045, hub, Basis(Vector3.RIGHT, PI / 2.0))
		for spoke in 4:
			kit.box("timber", Vector3(0.86, 0.05, 0.04), hub, Basis(Vector3.BACK, spoke * PI / 4.0))
		kit.box("timber", Vector3(1.7, 0.07, 0.07), Vector3(kit.half.x + 0.7, floor_at - 0.02, z * 0.4), Basis(Vector3.BACK, -0.2))


static func field_wall(kit: PropKit) -> void:
	_courses(kit, "stones", Vector2(0.46, 0.25), 0.3, 0.4, 0.05)


static func sandbags(kit: PropKit) -> void:
	_courses(kit, "canvas", Vector2(0.6, 0.2), 0.12, 0.08, 0.07)


static func _courses(kit: PropKit, material: String, block: Vector2, tilt: float, uneven: float, bevel: float) -> void:
	var size := kit.size
	for row in ceili(size.y / block.y):
		for i in ceili(size.x / block.x) + 1:
			var x := -kit.half.x + (i + (0.5 if row % 2 else 0.0)) * block.x
			if x > kit.half.x:
				continue
			var extents := Vector3(
				block.x * (1.02 + kit.random.spread(uneven)),
				block.y * (1.1 + kit.random.spread(uneven * 0.6)),
				size.z * (1.0 + kit.random.spread(uneven * 0.75)),
			)
			var turned := Basis.from_euler(Vector3(0.0, kit.random.spread(tilt), kit.random.spread(0.12)))
			kit.soft_box(material, extents, bevel, Vector3(x, -kit.half.y + (row + 0.45) * block.y, kit.random.spread(0.05)), turned)


static func _lengthways(kit: PropKit) -> Basis:
	return Basis.IDENTITY if kit.size.x > kit.size.z else Basis(Vector3.UP, PI / 2.0)
