extends TestCase

const DT := 1.0 / 60.0


func test_keeps_the_planted_foot_planted() -> void:
	_walk("walking", Stance.Kind.STAND, PlayerTuning.SLOW_SPEED.x)
	_walk("jogging", Stance.Kind.STAND, PlayerTuning.NORMAL_SPEED.x)
	_walk("crouch walking", Stance.Kind.CROUCH, PlayerTuning.NORMAL_SPEED.y)


func test_never_breaks_whatever_is_mixed_together() -> void:
	var solver := PoseSolver.new()
	var input := PoseInput.new()
	for mix in 1500:
		_choose(input, mix)
		solver.blend(input)
		solver.finish(input, DT)
		for bone: Rig.Bone in Rig.Bone.COUNT:
			var pose := solver.bones[bone]
			var sound := pose.is_finite() and pose.basis.is_conformal() and absf(pose.basis.determinant() - 1.0) < 1e-3 and pose.origin.length() < 2.5
			if not sound:
				check(false, "%s breaks in mix %d" % [Rig.Bone.find_key(bone), mix])
				return


func test_every_bone_keeps_its_length() -> void:
	var solver := PoseSolver.new()
	var input := PoseInput.new()
	input.lowness = 1.0
	input.speed = 1.5
	solver.blend(input)
	solver.finish(input, DT)
	for bone: Rig.Bone in [Rig.Bone.THIGH_L, Rig.Bone.SHIN_L, Rig.Bone.UPPER_ARM_R, Rig.Bone.FORE_ARM_R]:
		var length := solver.bones[bone].origin.distance_to(solver.bones[bone + 1].origin)
		near(length, Rig.FROM[bone].distance_to(Rig.TO[bone]), 0.001, "%s" % Rig.Bone.find_key(bone))


func _walk(how: String, stance: Stance.Kind, speed: float) -> void:
	var solver := PoseSolver.new()
	var input := PoseInput.new()
	input.lowness = stance
	input.speed = speed
	var travelled := 0.0
	var slid := 0.0
	var walked := 0.0
	var planted := NAN
	for i in 600:
		travelled += speed * DT
		input.gait = fposmod(travelled / Stance.stride_length(stance, speed), 1.0)
		solver.blend(input)
		solver.finish(input, DT)
		var foot := solver.bones[Rig.Bone.FOOT_L].origin
		if input.gait <= 0.08 or input.gait >= 0.24 or foot.y >= 0.13:
			planted = NAN
			continue
		var at := travelled + foot.z
		if not is_nan(planted):
			slid += absf(at - planted)
			walked += speed * DT
		planted = at
	check(walked > 1.0, "%s plants a foot" % how)
	check(slid / walked < 0.1, "%s slides %.3f of the way" % [how, slid / walked])


func _choose(input: PoseInput, mix: int) -> void:
	var random := SeededRandom.new(mix)
	input.lowness = random.within(0.0, 2.0)
	input.speed = random.within(0.0, 7.0)
	input.gait = random.next()
	input.air = roundf(random.next())
	input.cover = roundf(random.next())
	input.aim = roundf(random.next())
	input.since_throw = random.within(0.0, 1.0)
	input.since_pickup = random.within(0.0, 1.0)
	input.diving = random.next() > 0.6
	input.dive_time = random.within(0.0, PlayerTuning.DIVE_TIME)
	input.since_landing = maxf(0.0, input.dive_time - 0.43)
	input.traversing = random.next() > 0.7
	input.climbing = random.next() > 0.5
	input.traverse_progress = random.next()
	input.lip = Vector3(0.0, 1.0, 0.3)
	input.left_floor = random.spread(0.8)
	input.right_floor = random.spread(0.8)
