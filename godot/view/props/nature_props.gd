class_name NatureProps


static func rock(kit: PropKit) -> void:
	kit.add("rock", ConvexHull.mesh(RockShape.points(kit.prop)))


static func log(kit: PropKit) -> void:
	var radius := kit.half.y
	kit.rod("bark", radius * 0.88, radius, kit.size.x, 14, Vector3.ZERO, PropKit.SIDEWAYS)
	for i in 3:
		var along := kit.random.spread(kit.half.x * 1.5)
		var turned := Basis.from_euler(Vector3(kit.random.spread(1.6), 0.0, kit.random.spread(1.2)))
		kit.rod("bark", 0.03, 0.05, 0.35, 6, Vector3(along, radius * 0.9, 0.0), turned)


static func stump(kit: PropKit) -> void:
	kit.rod("bark", kit.half.x, kit.half.x * 1.35, kit.size.y, 13)
	kit.rod("cut_wood", kit.half.x * 0.93, kit.half.x * 0.93, 0.02, 13, Vector3(0.0, kit.half.y + 0.005, 0.0))


static func snag(kit: PropKit) -> void:
	kit.rod("deadwood", 0.06, kit.half.x * 1.25, kit.size.y, 9)
	for i in 9:
		var length := 0.5 + kit.random.next() * 1.1
		var turned := Basis(Vector3.UP, kit.random.next() * TAU) * Basis(Vector3.BACK, 0.7 + kit.random.next() * 0.6)
		var joint := Vector3(0.0, kit.half.y * (kit.random.next() - 0.1), 0.0)
		kit.rod("deadwood", 0.012, 0.045, length, 6, joint + turned.y * length * 0.5, turned)


static func well(kit: PropKit) -> void:
	var radius := kit.half.x
	for row in 6:
		for i in 12:
			var turned := Basis(Vector3.UP, (i + (row % 2) * 0.5) / 12.0 * TAU + kit.random.spread(0.05))
			var at := turned * Vector3(0.0, 0.0, radius - 0.1) + Vector3(0.0, kit.half.y - 0.1 - row * 0.23, 0.0)
			kit.soft_box("stones", Vector3(0.42, 0.23, 0.26), 0.04, at, turned)
	kit.rod("black", radius - 0.2, radius - 0.2, 0.02, 18, Vector3(0.0, kit.half.y - 0.35, 0.0))
	kit.rod("timber", radius - 0.02, radius - 0.02, 0.05, 7, Vector3(0.0, kit.half.y - 0.02, 0.0), Basis.from_scale(Vector3(0.6, 1.0, 1.02)))


static func hollow_log(kit: PropKit) -> void:
	var twist := kit.random.next() * TAU
	var ragged := func(angle: float) -> float: return 1.0 + sin(angle * 5.0 + twist) * 0.045 + sin(angle * 11.0) * 0.02
	var wobble := func(x: float, angle: float) -> float: return sin(angle * 3.0 + x * 0.9) * 0.03 + sin(angle * 7.0 + x * 2.1) * 0.015
	Tube.add(kit, "bark", "hollow", "cut_wood", ragged, wobble)
	for i in 4:
		var angle := 0.5 + kit.random.next() * 2.1
		var out := Vector3(0.0, sin(angle), cos(angle))
		var at := Vector3(kit.random.spread(kit.half.x * 1.5), 0.0, 0.0) + out * (kit.half.y + 0.18)
		kit.rod("bark", 0.05, 0.11, 0.6, 7, at, Basis(Quaternion(Vector3.UP, out)))


static func drain(kit: PropKit) -> void:
	Tube.add(kit, "concrete", "dark_concrete", "concrete", func(_angle: float) -> float: return 1.0, func(_x: float, _angle: float) -> float: return 0.0)
	for end in PropKit.ENDS:
		kit.ring("concrete", kit.half.y, 0.045, Vector3(end * (kit.half.x - 0.12), 0.0, 0.0), PropKit.SIDEWAYS)

