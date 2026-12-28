class_name Sim
extends RefCounted

enum Phase { PLAYING, CAUGHT, REACHED }

const TICK := LevelClock.TICK
const VIEW_BEHIND := 2.8
const VIEW_REACH := 65.0
const VIEW_HALF_ANGLE := 0.75

var level: Level
var physics := PhysicsWorld.new()
var events := SimEvents.new()
var player: Player
var guards: Array[Guard] = []
var throwing: Throwing
var disguise: Disguise
var camouflage: Camouflage
var phase := Phase.PLAYING
var tick := 0
var times_spotted := 0

var _guard_bodies: Array[RID] = []
var _noises: Array[Disturbance] = []
var _target := Target.new()
var _allowed := Command.new()


func _init(place: Level, from: Checkpoint) -> void:
	level = place
	LevelBodies.new(physics, level)
	player = Player.new(level, physics, events)
	throwing = Throwing.new(physics, player, events)
	disguise = Disguise.new(player, events)
	camouflage = Camouflage.new(level, physics, player, disguise, events)
	for post in level.guards:
		guards.append(Guard.new(guards.size(), post.round, physics, level.nav, events))
		_guard_bodies.append(physics.add_actor(GuardTuning.HEIGHT, GuardTuning.RADIUS))
	reset(from)


func reset(from: Checkpoint) -> void:
	tick = from.tick
	phase = Phase.PLAYING
	times_spotted = 0
	player.place(from.x, from.z, from.yaw)
	player.set_stance(from.stance as Stance.Kind)
	player.lowness = player.stance
	throwing.reset(Items.counts(from.carrying), _placed_items())
	disguise.reset()
	camouflage.uniform = Uniforms.id_of(from.uniform)
	camouflage.reset()
	for guard in guards:
		guard.reset(tick)
	_place_guard_bodies()
	events.end_step()
	events.begin_step()


func hunted() -> bool:
	for guard in guards:
		if guard.state == Guard.State.ALERT:
			return true
	return false


func close_call() -> Guard:
	if hunted():
		return null
	var closest: Guard = null
	for guard in guards:
		if guard.state != Guard.State.DOUBLE_TAKE:
			continue
		if not closest or guard.double_take_left() < closest.double_take_left():
			closest = guard
	return closest


func step(command: Command) -> void:
	events.begin_step()
	if phase != Phase.CAUGHT:
		_advance(command)
	events.end_step()


func _advance(command: Command) -> void:
	tick += 1
	_step_player(command)
	_step_thrown()
	_recognise_guards(command.yaw)
	camouflage.step(_anyone_on_edge(), TICK)
	_step_guards()
	_place_guard_bodies()
	if phase == Phase.PLAYING:
		_judge()


func _placed_items() -> Array[LyingItem]:
	var placed: Array[LyingItem] = []
	for pickup in level.pickups:
		var at := level.standing_at(pickup.at)
		var under := physics.landing(at)
		placed.append(LyingItem.new(Items.kind_of(pickup.item), (under.point if under else at) + Vector3.UP * FlyingItem.RADIUS))
	return placed


func _step_player(command: Command) -> void:
	_allowed.copy(command)
	disguise.restrict(_allowed, Command.Hands.AIMING if throwing.busy() else Command.Hands.FREE, TICK)
	throwing.restrict(_allowed, TICK)
	player.step(_allowed, _hands(), TICK)


func _hands() -> Command.Hands:
	if disguise.worn:
		return Command.Hands.FULL
	return Command.Hands.AIMING if throwing.arm_raised() else Command.Hands.FREE


func _step_thrown() -> void:
	throwing.step(guards, TICK)
	for event in events.list:
		if event.type == SimEvent.Type.STRUCK:
			guards[event.who].feel(event.position)


func _anyone_on_edge() -> bool:
	for guard in guards:
		if guard.on_edge():
			return true
	return false


func _step_guards() -> void:
	_listen()
	_target.follow(player, camouflage.hidden)
	for guard in guards:
		for noise in _noises:
			guard.hear(noise)
		guard.step(tick, _target, TICK)
	for event in events.list:
		if event.type == SimEvent.Type.ALERT:
			_raise_alarm(guards[event.who])


func _listen() -> void:
	_noises.clear()
	for event in events.list:
		var noise := Disturbance.of(event, player.position, disguise.worn)
		if noise:
			_noises.append(noise)


func _raise_alarm(from: Guard) -> void:
	times_spotted += 1
	for guard in guards:
		if guard != from and Flat.distance(guard.position, from.position) < GuardTuning.CALL_RANGE:
			guard.come_to(from.last_known)


func _place_guard_bodies() -> void:
	for guard in guards:
		var body := _guard_bodies[guard.id]
		physics.set_present(body, guard.present)
		if guard.present:
			physics.place(body, guard.position + Vector3.UP * GuardTuning.HEIGHT * 0.5)


func _judge() -> void:
	for guard in guards:
		if _catches(guard):
			phase = Phase.CAUGHT
			events.add_from(SimEvent.Type.CAUGHT, guard.id)
			return
	if Vector2(player.position.x, player.position.z).distance_to(level.goal) < level.goal_radius:
		phase = Phase.REACHED
		events.add(SimEvent.Type.REACHED)


func _catches(guard: Guard) -> bool:
	return (
		guard.present and guard.state == Guard.State.ALERT and guard.seeing
		and Flat.distance(guard.position, player.position) < GuardTuning.CATCH_RANGE
		and absf(guard.position.y - player.position.y) < GuardTuning.CATCH_REACH
	)


func _recognise_guards(yaw: float) -> void:
	var eye := player.position + Vector3.UP * player.height()
	var lens := player.position - Flat.heading(yaw) * VIEW_BEHIND
	for guard in guards:
		if guard.known or not guard.present or Flat.distance(guard.position, player.position) > VIEW_REACH:
			continue
		if absf(angle_difference(yaw, Flat.yaw_of(guard.position - lens))) <= VIEW_HALF_ANGLE:
			guard.known = not physics.blocked(eye, guard.position + Vector3.UP * GuardTuning.FACE)
