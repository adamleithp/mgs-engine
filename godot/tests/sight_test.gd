extends TestCase


func _facing_a_wall(high: float) -> Array:
	var wall := Prop.new_of("wall", Vector2(0.0, 6.0))
	wall.size = Vector3(20.0, high, 0.4)
	wall.rise = high * 0.5
	var level := Field.new().with(wall).post(Vector2(0.0, 12.0), PI).open()
	var physics := PhysicsWorld.new()
	LevelBodies.new(physics, level)
	return [level, physics]


func test_the_watch_map_shows_what_a_guard_would_notice() -> void:
	for stance: Stance.Kind in [Stance.Kind.STAND, Stance.Kind.CROUCH]:
		var scene := _facing_a_wall(1.0)
		var level: Level = scene[0]
		var physics: PhysicsWorld = scene[1]
		var onlooker := Onlooker.new()
		onlooker.stance = stance
		onlooker.hidden = 0.0
		var map := WatchMap.new(level, physics, onlooker)
		level.length = 1
		while map.progress < 1.0:
			map.step()
		var pose := RoundPose.new()
		level.guards[0].round.sample(0, pose)
		var target := Target.new()
		target.hidden = onlooker.hidden
		var seen := 0
		for x in range(-15, 16, 2):
			for z in range(-19, 20, 2):
				target.position = Vector3(x, 0.0, z)
				for i in 3:
					target.outline[i] = target.position + Vector3.UP * onlooker.heights[i]
				var noticed := Sight.perceive(pose.position, pose.heading, false, target, physics) > 0.0
				seen += int(noticed)
				if noticed != (map.share_at(Vector2(x, z)) > 0.0):
					failures.append("stance %d at %d, %d: noticed is %s" % [stance, x, z, noticed])
					return
		check(seen > 20, "sees something: %d" % seen)


func test_the_player_is_as_tall_as_the_onlooker() -> void:
	var sim := play(Field.new())
	var onlooker := Onlooker.new()
	var target := Target.new()
	for stance: Stance.Kind in [Stance.Kind.STAND, Stance.Kind.CROUCH, Stance.Kind.PRONE]:
		sim.player.set_stance(stance)
		hold(sim, go(), 1.5)
		target.follow(sim.player, 0.0)
		onlooker.stance = stance
		for i in 3:
			near(target.outline[i].y - sim.player.position.y, onlooker.heights[i], 0.001, "stance %d, point %d" % [stance, i])
