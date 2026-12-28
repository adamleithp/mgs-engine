extends TestCase


func _sheep(field := Field.new()) -> Sim:
	var sim := play(field)
	hold(sim, pressing(Command.Press.DISGUISE), 1.0)
	return sim


func test_goes_on_and_comes_off() -> void:
	var sim := _sheep()
	check(sim.disguise.convincing(), "on")
	same(sim.player.stance, Stance.Kind.CROUCH, "on all fours")
	hold(sim, pressing(Command.Press.CROUCH), 0.5)
	check(not sim.disguise.worn, "off")


func test_ambling_in_grass_fools_a_guard() -> void:
	var sim := _sheep(Field.new().post(Vector2(0, 16), PI))
	hold(sim, go(LEFT), 6.0)
	check(sim.camouflage.hidden > 80.0, "hidden %.0f" % sim.camouflage.hidden)
	check(sim.guards[0].state != Guard.State.ALERT, "no alarm")


func test_bleats_bring_guards_without_alarm() -> void:
	var sim := _sheep(Field.new().post(Vector2(0, 10), 0.0))
	hold(sim, aim(), 0.1)
	same(sim.guards[0].state, Guard.State.CURIOUS, "comes to look")
	same(sim.times_spotted, 0, "no alarm")


func test_hurrying_spoils_it() -> void:
	var sim := _sheep()
	hold(sim, go(FORWARD * 0.6), 2.0)
	var ambling := sim.camouflage.hidden
	hold(sim, sprint(), 2.0)
	check(sim.camouflage.hidden < ambling, "hurrying %.0f, ambling %.0f" % [sim.camouflage.hidden, ambling])
