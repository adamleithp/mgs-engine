class_name Throwing
extends RefCounted

enum Arm { IDLE, AIMING, RELEASING }

const LONG_AGO := 99.0
const REACH := 1.5
const WIND_UP := 0.22
const RELEASE_DELAY := 0.1
const LONGEST_FLIGHT := 6.0
const LIFETIME := 12.0
const GRIP := 0.72
const SHATTERS_AT := 2.5
const AUDIBLE_AT := 1.2
const AT_REST := 0.7
const SWING_TIME := 0.32

var carried := PackedInt32Array([0, 0, 0, 0])
var selected := Items.Kind.ROCK
var since_throw := LONG_AGO
var since_pickup := LONG_AGO
var lying: Array[LyingItem] = []
var flying: Array[FlyingItem] = []

var _physics: PhysicsWorld
var _player: Player
var _events: SimEvents
var _arm := Arm.IDLE
var _arm_time := 0.0
var _let_go := false
var _thrown := Items.Kind.ROCK
var _thrown_yaw := 0.0
var _thrown_pitch := 0.0
var _trigger_released := true


func _init(physics: PhysicsWorld, player: Player, events: SimEvents) -> void:
	_physics = physics
	_player = player
	_events = events


func reset(carrying: PackedInt32Array, placed: Array[LyingItem]) -> void:
	carried = carrying.duplicate()
	selected = _anything_carried()
	lying = placed
	flying.clear()
	_arm = Arm.IDLE
	_trigger_released = true
	since_throw = LONG_AGO
	since_pickup = LONG_AGO


func aiming() -> bool:
	return _arm == Arm.AIMING


func drawn() -> float:
	return minf(1.0, _arm_time / WIND_UP) if _arm == Arm.AIMING else 0.0


func busy() -> bool:
	return _arm != Arm.IDLE


func arm_raised() -> bool:
	return busy() or since_throw < SWING_TIME


func in_hand() -> int:
	match _arm:
		Arm.AIMING:
			return selected
		Arm.RELEASING:
			return _thrown
	return -1


func select(kind: Items.Kind) -> void:
	if kind == selected:
		return
	selected = kind
	if carried[kind] == 0:
		cancel()


func cancel() -> void:
	if _arm != Arm.AIMING:
		return
	_arm = Arm.IDLE
	_trigger_released = false
	_events.add(SimEvent.Type.CANCEL)


func nearest() -> LyingItem:
	var at := _player.position
	var shoulder := at + Vector3.UP * _player.height() * 0.8
	var best: LyingItem = null
	var best_distance := REACH
	for item in lying:
		var distance := Flat.distance(item.position, at)
		var rise := item.position.y - at.y
		if distance >= best_distance or rise < -0.8 or rise > 1.5:
			continue
		if _physics.blocked(shoulder, item.position + Vector3.UP * 0.12):
			continue
		best = item
		best_distance = distance
	return best


func restrict(command: Command, dt: float) -> void:
	since_throw += dt
	since_pickup += dt
	if not command.aim:
		_trigger_released = true
	var backing_out := aiming() and command.pressed != 0
	if backing_out or not _player.hands_free():
		cancel()
	if backing_out:
		command.pressed = 0
	_move_arm(command, dt)
	if command.pressing(Command.Press.INTERACT) and not busy() and _player.hands_free():
		_take()


func predict(yaw: float, pitch: float, dt: float) -> ThrowArc:
	var arc := ThrowArc.new()
	var item := _launched(selected, yaw, pitch)
	arc.points.append(item.position)
	for i in roundi(LONGEST_FLIGHT / dt):
		var hit := item.fly(_physics, dt)
		arc.points.append(item.position)
		if hit:
			arc.lands = true
			arc.normal = _physics.sweep_normal
			arc.heard = Items.NOISE[selected]
			break
	return arc


func step(guards: Array[Guard], dt: float) -> void:
	for i in range(flying.size() - 1, -1, -1):
		var item := flying[i]
		item.age += dt
		var hit := item.fly(_physics, dt)
		var normal := _physics.sweep_normal
		var struck: Guard = null if hit or item.bounces > 0 else _guard_at(guards, item.position)
		var broke := false
		if hit:
			broke = _bounce(item, normal)
		elif struck:
			broke = _strike(item, struck)
		var settled := hit and normal.y > 0.5 and item.velocity.length() < AT_REST
		if broke or settled or item.age >= LIFETIME:
			flying.remove_at(i)
			if not broke:
				_come_to_rest(item)


func _anything_carried() -> Items.Kind:
	for kind: Items.Kind in Items.Kind.values():
		if carried[kind] > 0:
			return kind
	return Items.Kind.ROCK


func _take() -> void:
	var item := nearest()
	if not item:
		return
	if carried[item.kind] >= Items.CARRY_LIMIT:
		_events.add_item(SimEvent.Type.FULL, item.kind)
		return
	lying.erase(item)
	carried[item.kind] += 1
	if carried[selected] == 0:
		selected = item.kind
	since_pickup = 0.0
	_events.add_item(SimEvent.Type.PICKUP, item.kind)


func _move_arm(command: Command, dt: float) -> void:
	_arm_time += dt
	match _arm:
		Arm.RELEASING:
			if _arm_time >= RELEASE_DELAY:
				_launch()
		Arm.AIMING:
			_let_go = _let_go or not command.aim
			if _let_go and _arm_time >= WIND_UP:
				_release(command)
		Arm.IDLE:
			if command.aim and _trigger_released and _player.hands_free():
				_take_aim()


func _take_aim() -> void:
	if carried[selected] == 0:
		_trigger_released = false
		_events.add_item(SimEvent.Type.EMPTY, selected)
		return
	_arm = Arm.AIMING
	_arm_time = 0.0
	_let_go = false
	_events.add(SimEvent.Type.AIM)


func _release(command: Command) -> void:
	_trigger_released = not command.aim
	carried[selected] -= 1
	_arm = Arm.RELEASING
	_arm_time = 0.0
	_thrown = selected
	_thrown_yaw = command.yaw
	_thrown_pitch = command.pitch
	since_throw = 0.0


func _launch() -> void:
	_arm = Arm.IDLE
	flying.append(_launched(_thrown, _thrown_yaw, _thrown_pitch))
	_events.add_item(SimEvent.Type.THROW, _thrown)
	if carried[selected] == 0:
		var next := _anything_carried()
		if carried[next] > 0:
			selected = next


func _launched(kind: Items.Kind, yaw: float, pitch: float) -> FlyingItem:
	var shoulder := _player.position + Vector3.UP * Stance.by_lowness(_player.lowness, Vector3(1.72, 1.28, 0.62))
	var forward := Flat.heading(yaw)
	var hand := shoulder + forward * 0.22 + Vector3(-forward.z, 0.0, forward.x) * 0.24
	if _physics.blocked(shoulder, hand) or not _physics.sphere_clear(hand, FlyingItem.RADIUS + 0.02):
		hand = shoulder
	var rise := clampf(0.38 - pitch * 1.1, -0.6, 1.15)
	var item := FlyingItem.new()
	item.kind = kind
	item.position = hand
	item.velocity = (forward * cos(rise) + Vector3.UP * sin(rise)) * Items.SPEED[kind]
	item.thrown_from = _player.position
	return item


func _guard_at(guards: Array[Guard], at: Vector3) -> Guard:
	for guard in guards:
		var rise := at.y - guard.position.y
		if guard.present and rise > 0.0 and rise < GuardTuning.HEIGHT and Flat.distance(at, guard.position) < GuardTuning.RADIUS:
			return guard
	return null


func _bounce(item: FlyingItem, normal: Vector3) -> bool:
	var hard := -item.velocity.dot(normal)
	var broke := Items.BREAKS[item.kind] and hard > SHATTERS_AT
	if hard > AUDIBLE_AT:
		var loud := Items.NOISE[item.kind]
		_announce_impact(item, hard, broke, loud if item.bounces == 0 else minf(loud * 0.5, hard * 1.2))
		item.bounces += 1
	var into := normal * -hard
	item.velocity = (item.velocity - into) * GRIP - into * Items.BOUNCE[item.kind]
	return broke


func _strike(item: FlyingItem, guard: Guard) -> bool:
	var struck := _events.add(SimEvent.Type.STRUCK)
	struck.who = guard.id
	struck.position = item.thrown_from
	var breaks := Items.BREAKS[item.kind]
	_announce_impact(item, item.velocity.length(), breaks, Items.NOISE[item.kind] * 0.5)
	item.velocity = Vector3(item.velocity.x * -0.15, 1.0, item.velocity.z * -0.15)
	item.bounces += 1
	return breaks


func _announce_impact(item: FlyingItem, hard: float, broke: bool, heard: float) -> void:
	var impact := _events.add(SimEvent.Type.IMPACT)
	impact.item = item.kind
	impact.position = item.position
	impact.speed = hard
	impact.broke = broke
	impact.heard = heard


func _come_to_rest(item: FlyingItem) -> void:
	var under := _physics.ground(item.position + Vector3.UP * 0.3)
	var at := under.point + Vector3.UP * FlyingItem.RADIUS if under else item.position
	lying.append(LyingItem.new(item.kind, at))
