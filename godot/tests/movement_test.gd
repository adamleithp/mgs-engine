extends TestCase

const HIGH := 2.5


func test_every_stance_reaches_its_speeds() -> void:
	for stance: Stance.Kind in Stance.Kind.values():
		var sim := play(Field.new())
		sim.player.set_stance(stance)
		hold(sim, go(), 1.5)
		hold(sim, slowly(), 1.5)
		near(sim.player.speed(), PlayerTuning.SLOW_SPEED[stance], 0.05, "slow %d" % stance)
		hold(sim, go(FORWARD), 1.5)
		near(sim.player.speed(), PlayerTuning.NORMAL_SPEED[stance], 0.05, "normal %d" % stance)
		hold(sim, sprint(), 1.5)
		near(sim.player.speed(), PlayerTuning.FAST_SPEED[stance], 0.05, "fast %d" % stance)
		hold(sim, go(), 1.0)
		same(sim.player.speed(), 0.0, "stops %d" % stance)


func test_diagonals_follow_the_camera_and_are_not_faster() -> void:
	var sim := play(Field.new())
	hold(sim, facing(PI / 2.0, 0.0, Vector2(1.0, 1.0)), 2.0)
	near(sim.player.speed(), PlayerTuning.NORMAL_SPEED.x, 0.05, "speed")
	check(sim.player.position.x > 3.0 and sim.player.position.z > 3.0, "heads right of the camera")


func test_half_a_stick_walks() -> void:
	var sim := play(Field.new())
	hold(sim, go(FORWARD * 0.5), 1.5)
	near(sim.player.speed(), PlayerTuning.SLOW_SPEED.x, 0.05, "speed")


func test_stances_go_down_and_up() -> void:
	var sim := play(Field.new())
	for wanted: Array in [
		[Command.Press.CROUCH, Stance.Kind.CROUCH], [Command.Press.PRONE, Stance.Kind.PRONE],
		[Command.Press.CROUCH, Stance.Kind.CROUCH], [Command.Press.CROUCH, Stance.Kind.STAND],
	]:
		var press: Command.Press = wanted[0]
		hold(sim, pressing(press), 1.0)
		same(sim.player.stance, wanted[1], "stance")
		near(sim.player.lowness, sim.player.stance, 0.001, "lowness")


func test_no_standing_under_a_low_ceiling() -> void:
	var sim := play(Field.new(), [block(0, 4, 4, 1, 3, 0.8)])
	hold(sim, pressing(Command.Press.PRONE), 1.0)
	hold(sim, go(FORWARD), 4.5)
	check(sim.player.position.z > 3.0, "crawls under, z %.2f" % sim.player.position.z)
	hold(sim, pressing(Command.Press.CROUCH), 0.5)
	same(sim.player.stance, Stance.Kind.PRONE, "under the ceiling")
	hold(sim, go(FORWARD), 5.0)
	hold(sim, pressing(Command.Press.CROUCH), 0.5)
	same(sim.player.stance, Stance.Kind.CROUCH, "clear of it")


func test_crouching_does_not_fit_where_only_crawling_does() -> void:
	var sim := play(Field.new(), [block(0, 4, 8, 1, 3, 0.8)])
	hold(sim, pressing(Command.Press.CROUCH), 0.5)
	hold(sim, sprint(), 4.0)
	check(sim.player.position.z < 2.4, "stopped, z %.2f" % sim.player.position.z)


func test_prone_limbs_stay_out_of_walls() -> void:
	var sim := play(Field.new(), [block(0, 3, 10, HIGH, 0.4)])
	hold(sim, pressing(Command.Press.PRONE), 1.0)
	hold(sim, go(FORWARD), 6.0)
	check(sim.player.position.z + PlayerTuning.PRONE_REACH + PlayerTuning.PRONE_PROBE < 2.85, "head, z %.2f" % sim.player.position.z)
	var deepest: Array[float] = [0.0]
	hold(sim, go(RIGHT), 3.0, func() -> void:
		deepest[0] = maxf(deepest[0], sim.player.position.z + absf(cos(sim.player.facing)) * PlayerTuning.PRONE_REACH))
	check(deepest[0] < 2.8, "limbs while turning %.2f" % deepest[0])


func test_lying_down_beside_a_wall_turns_along_it() -> void:
	var sim := play(Field.new(), [block(0, 0.6, 10, HIGH, 0.4)])
	hold(sim, pressing(Command.Press.PRONE), 1.0)
	same(sim.player.stance, Stance.Kind.PRONE, "stance")
	check(absf(cos(sim.player.facing)) < 0.6, "heading")


func test_no_lying_down_without_floor_room() -> void:
	var sim := play(Field.new(), [block(0, 0.7, 2, 2, 0.6), block(0, -0.7, 2, 2, 0.6), block(0.7, 0, 0.6, 2, 2), block(-0.7, 0, 0.6, 2, 2)])
	hold(sim, pressing(Command.Press.PRONE), 0.2)
	same(sim.player.stance, Stance.Kind.STAND, "stance")


func test_crawls_over_a_low_platform() -> void:
	var sim := play(Field.new(), [block(0, 4, 8, 0.25, 4)])
	hold(sim, pressing(Command.Press.PRONE), 1.0)
	var top: Array[float] = [0.0]
	hold(sim, go(FORWARD), 10.0, func() -> void: top[0] = maxf(top[0], sim.player.position.y))
	near(top[0], 0.25, 0.05, "top")
	check(sim.player.position.z > 6.5, "over it, z %.2f" % sim.player.position.z)
	same(sim.player.stance, Stance.Kind.PRONE, "stance")


func test_backs_up_feet_first() -> void:
	var sim := play(Field.new())
	hold(sim, pressing(Command.Press.PRONE), 1.0)
	hold(sim, go(BACK), 2.0)
	check(sim.player.reversing and sim.player.position.z < -0.6 and absf(sim.player.facing) < 0.1, "z %.2f" % sim.player.position.z)


func test_vaults_a_low_wall() -> void:
	var sim := play(Field.new(), [block(0, 4, 8, 0.95, 0.5)])
	hold(sim, go(FORWARD), 0.85)
	hold(sim, pressing(Command.Press.ACTION, FORWARD), 0.1)
	same(sim.player.mode(), Activity.Mode.VAULT, "mode")
	hold(sim, go(FORWARD), 1.0)
	check(sim.player.position.z > 4.3 and sim.player.position.y < 0.1, "far side %s" % sim.player.position)


func test_mantles_a_ledge_and_climbs_a_taller_one() -> void:
	var kinds: Dictionary[float, Traverse.Kind] = {1.0: Traverse.Kind.MANTLE, 1.8: Traverse.Kind.CLIMB}
	for height in kinds:
		var sim := play(Field.new(), [block(0, 3, 6, height, 4)])
		hold(sim, slowly(), 0.3)
		hold(sim, pressing(Command.Press.ACTION), 0.05)
		check(sim.player.traverse() != null and sim.player.traverse().kind == kinds[height], "kind at %.1f" % height)
		hold(sim, go(), 1.5)
		near(sim.player.position.y, height, 0.05, "on top")


func test_will_not_climb_too_tall_or_lidded() -> void:
	var tall := play(Field.new(), [block(0, 1.2, 6, 2.6, 1)])
	check(Traverse.plan(tall.player, Vector3.BACK) == null, "tall")
	var lidded := play(Field.new(), [block(0, 1.2, 6, 1, 1), block(0, 1.2, 6, 1, 1, 1.3)])
	check(Traverse.plan(lidded.player, Vector3.BACK) == null, "lidded")


func test_dives_into_prone_and_knows_when_it_lands() -> void:
	var flat := _dive_lands_after([])
	near(flat, 0.43, 0.05, "flat")
	check(_dive_lands_after([block(0, 1, 6, 1.2, 6)]) > flat + 0.08, "off a ledge")
	var sim := play(Field.new())
	hold(sim, sprint(), 1.0)
	hold(sim, pressing(Command.Press.ACTION), 1.2)
	same([sim.player.stance, sim.player.mode()], [Stance.Kind.PRONE, Activity.Mode.GROUND], "after")


func _dive_lands_after(blocks: Array[AABB]) -> float:
	var sim := play(Field.new(), blocks)
	hold(sim, sprint(), 0.8)
	hold(sim, pressing(Command.Press.ACTION, FORWARD), 0.0)
	var landed: Array[float] = [INF]
	hold(sim, go(), 0.9, func() -> void:
		if sim.player.dive() and sim.player.dive().landed():
			landed[0] = sim.player.dive().landed_at)
	return landed[0]


func test_does_not_dive_through_a_wall() -> void:
	var sim := play(Field.new(), [block(0, 8, 10, 3, 0.3)])
	hold(sim, sprint(), 1.1)
	var furthest: Array[float] = [0.0]
	hold(sim, pressing(Command.Press.ACTION), 1.5, func() -> void: furthest[0] = maxf(furthest[0], sim.player.position.z))
	check(furthest[0] < 7.6, "z %.2f" % furthest[0])


func test_rolls_sideways() -> void:
	var sim := play(Field.new())
	hold(sim, pressing(Command.Press.PRONE), 1.0)
	hold(sim, pressing(Command.Press.ACTION, RIGHT), 0.5)
	same(sim.player.mode(), Activity.Mode.ROLL, "mode")
	hold(sim, go(), 0.5)
	check(sim.player.position.x < -0.8, "x %.2f" % sim.player.position.x)


func test_hills_keep_every_pace_close_to_level_speed() -> void:
	for degrees: float in [3.0, 20.0, 30.0, 40.0]:
		var sim := play(Field.new().sloping(tan(deg_to_rad(degrees))))
		for stance: Stance.Kind in Stance.Kind.values():
			for pace in 3:
				for yaw: float in [0.0, PI, PI / 2.0]:
					_check_hill_pace(sim, stance, pace, yaw, degrees)


func _check_hill_pace(sim: Sim, stance: Stance.Kind, pace: int, yaw: float, degrees: float) -> void:
	sim.player.place(0.0, 0.0, yaw)
	sim.player.set_stance(stance)
	var command := facing(yaw, 0.0, FORWARD)
	command.slow = pace == 0
	command.sprint = pace == 2
	hold(sim, facing(yaw), 1.5)
	hold(sim, command, 0.7)
	var from := sim.player.position
	hold(sim, command, 1.5)
	var speeds: Vector3 = [PlayerTuning.SLOW_SPEED, PlayerTuning.NORMAL_SPEED, PlayerTuning.FAST_SPEED][pace]
	near(Flat.distance(from, sim.player.position) / 1.5 / speeds[stance], 1.0, 0.15, "%d° stance %d pace %d heading %.1f" % [degrees, stance, pace, yaw])


func test_hills_hold_a_resting_body_still() -> void:
	var field := Field.new().sloping(0.7)
	var sim := play(field)
	for stance: Stance.Kind in Stance.Kind.values():
		sim.player.place(0.0, 0.0, 0.0)
		sim.player.set_stance(stance)
		hold(sim, go(), 1.0)
		var from := sim.player.position
		hold(sim, go(), 5.0)
		near(Flat.distance(from, sim.player.position), 0.0, 0.02, "stance %d" % stance)


func test_climbs_a_step_but_not_a_high_kerb() -> void:
	var low := play(Field.new(), [block(0, 4, 8, 0.28, 4)])
	hold(low, go(FORWARD), 1.4)
	near(low.player.position.y, 0.28, 0.05, "step")
	var high := play(Field.new(), [block(0, 4, 8, 0.6, 4)])
	hold(high, go(FORWARD), 2.0)
	check(high.player.position.y < 0.1, "kerb %.2f" % high.player.position.y)


func test_rolling_ground_never_throws_you_off() -> void:
	var field := Field.new().rolling(2.0)
	var sim := play(field)
	var worst: Array[float] = [0.0]
	var modes: Array[Activity.Mode] = []
	hold(sim, sprint(), 4.0, func() -> void:
		worst[0] = maxf(worst[0], absf(sim.player.position.y - field.level.height(0.0, sim.player.position.z)))
		modes.append(sim.player.mode()))
	check(modes.all(func(mode: Activity.Mode) -> bool: return mode == Activity.Mode.GROUND), "stays grounded")
	check(worst[0] < 0.25, "off the ground by %.2f" % worst[0])


func test_falls_off_a_ledge_and_lands() -> void:
	var sim := play(Field.new(), [block(0, 0, 4, HIGH, 4)])
	near(sim.player.position.y, HIGH, 0.05, "starts on top")
	var seen: Array[bool] = [false, false]
	hold(sim, go(FORWARD), 2.0, func() -> void:
		seen[0] = seen[0] or sim.player.mode() == Activity.Mode.AIR
		seen[1] = seen[1] or sim.events.list.any(func(e: SimEvent) -> bool: return e.type == SimEvent.Type.LAND))
	same(seen, [true, true], "air and landing")
	check(sim.player.position.y < 0.1, "down")
