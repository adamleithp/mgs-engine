class_name Guard
extends RefCounted

enum State { PATROL, REJOIN, CURIOUS, DOUBLE_TAKE, SEARCH, ALERT }

const ARRIVED_AT_NOISE := 1.6
const ARRIVED_CHASING := 0.8
const ARRIVED_SEARCHING := 1.4
const ARRIVED_REJOINING := 1.0
const SEARCH_PAUSE := 1.4
const NOWHERE := Vector3.INF

var id: int
var present := false
var state := State.PATROL
var look := 0.0
var notice := 0.0
var seeing := false
var known := false
var last_known := Vector3.ZERO

var position: Vector3:
	get:
		return _walker.position
var facing: float:
	get:
		return _walker.facing
var speed: float:
	get:
		return _walker.speed
var gait: float:
	get:
		return _walker.gait

var _round: Round
var _physics: PhysicsWorld
var _nav: NavMap
var _events: SimEvents
var _walker: Walker
var _pose := RoundPose.new()
var _pace := Pace.new(GuardTuning.CURIOUS_SPEED, 4.0, 1.0, false)
var _rng := RandomNumberGenerator.new()
var _head_clock := 0.0
var _state_time := 0.0
var _unseen := 0.0
var _pause := 0.0
var _convinced := false
var _goal := NOWHERE
var _look_goal := 0.0


func _init(index: int, schedule: Round, physics: PhysicsWorld, nav: NavMap, events: SimEvents) -> void:
	id = index
	_round = schedule
	_physics = physics
	_nav = nav
	_events = events
	_walker = Walker.new(physics, nav)


func reset(tick: int) -> void:
	_round.sample(tick, _pose)
	present = _pose.on_duty
	_walker.stand_at(_pose.position, _pose.facing)
	state = State.PATROL
	look = _pose.look
	notice = 0.0
	seeing = false
	known = false
	_convinced = false
	_rng.seed = 1000 + id * 77
	_head_clock = _rng.randf() * 10.0


func heading() -> float:
	return facing + look


func on_edge() -> bool:
	return state == State.DOUBLE_TAKE or state == State.ALERT or state == State.SEARCH


func double_take_left() -> float:
	return 1.0 - _state_time / GuardTuning.DOUBLE_TAKE if state == State.DOUBLE_TAKE else 0.0


func hear(noise: Disturbance) -> bool:
	if not present or state == State.ALERT or state == State.DOUBLE_TAKE:
		return false
	var away := Flat.distance(position, noise.position)
	if away > noise.radius:
		return false
	last_known = noise.position
	notice = maxf(notice, GuardTuning.CURIOUS_AT + 0.01 + 0.2 * (1.0 - away / noise.radius))
	if _undisturbed():
		_become(State.CURIOUS)
	else:
		_state_time = 0.0
		_walker.forget_path()
	return true


func feel(blow_from: Vector3) -> void:
	hear(Disturbance.new(blow_from, INF, Disturbance.Source.PLAYER))


func come_to(at: Vector3) -> void:
	if not present or state == State.ALERT:
		return
	last_known = at
	_become(State.SEARCH)


func step(tick: int, target: Target, dt: float) -> void:
	_round.sample(tick, _pose)
	if state == State.PATROL:
		present = _pose.on_duty
	if not present:
		seeing = false
		return
	var seen := Sight.perceive(position, heading(), state == State.ALERT, target, _physics)
	seeing = seen > 0.0
	_weigh(seen, target, dt)
	_react()
	_head_clock += dt
	_state_time += dt
	if state == State.PATROL:
		_walker.follow(_pose.position, _pose.facing, _pose.speed, dt)
		look = move_toward(look, _pose.look, GuardTuning.HEAD_TURN * dt)
		return
	_goal = NOWHERE
	_look_goal = 0.0
	_act(dt)
	look = move_toward(look, _look_goal, GuardTuning.HEAD_TURN * dt)
	if _goal == NOWHERE:
		_walker.stay(dt)
	elif not _walker.walk(_goal, _pace, dt):
		last_known = position


func _undisturbed() -> bool:
	return state == State.PATROL or state == State.REJOIN


func _become(next: State) -> void:
	if next == state:
		return
	var from := state
	state = next
	_state_time = 0.0
	_unseen = 0.0
	_pause = 0.0
	_walker.forget_path()
	_set_pace()
	if next == State.REJOIN:
		_convinced = false
	elif next == State.ALERT:
		notice = 1.0
	_announce(from)


func _set_pace() -> void:
	_pace.chasing = state == State.ALERT or state == State.REJOIN
	_pace.turn_rate = 8.0 if state == State.ALERT else 4.0
	_pace.rethink_every = 0.3 if state == State.ALERT else 1.0
	match state:
		State.CURIOUS:
			_pace.speed = GuardTuning.CURIOUS_SPEED
		State.SEARCH:
			_pace.speed = GuardTuning.SEARCH_SPEED
		State.ALERT:
			_pace.speed = GuardTuning.ALERT_SPEED


func _announce(from: State) -> void:
	match state:
		State.REJOIN:
			_events.add_from(SimEvent.Type.CALM, id)
		State.CURIOUS:
			_events.add_from(SimEvent.Type.SLIPPED if from == State.DOUBLE_TAKE else SimEvent.Type.CURIOUS, id)
		State.DOUBLE_TAKE:
			_events.add_from(SimEvent.Type.DOUBLE_TAKE, id)
		State.ALERT:
			_events.add_from(SimEvent.Type.ALERT, id)
		State.SEARCH:
			if from == State.ALERT:
				_events.add_from(SimEvent.Type.LOST, id)


func _weigh(seen: float, target: Target, dt: float) -> void:
	if seen > 0.0:
		var keenness := 1.0 if _undisturbed() else GuardTuning.KEENNESS
		notice = minf(1.0, notice + seen * GuardTuning.NOTICE_RATE * keenness * dt)
		if notice >= GuardTuning.CURIOUS_AT:
			last_known = target.position
	elif _undisturbed() or state == State.CURIOUS:
		notice = maxf(0.0, notice - GuardTuning.CALMING * dt)
	elif state != State.DOUBLE_TAKE:
		notice = maxf(0.3 if state == State.SEARCH else 0.6, notice - GuardTuning.COOLING * dt)


func _react() -> void:
	if state == State.ALERT or state == State.DOUBLE_TAKE:
		return
	if notice >= 1.0:
		var doubting := state != State.SEARCH and not _convinced
		_convinced = true
		_become(State.DOUBLE_TAKE if doubting else State.ALERT)
	elif _undisturbed() and notice >= GuardTuning.CURIOUS_AT:
		_become(State.CURIOUS)


func _act(dt: float) -> void:
	match state:
		State.REJOIN:
			_rejoin(dt)
		State.CURIOUS:
			_investigate(dt)
		State.DOUBLE_TAKE:
			_look_twice(dt)
		State.ALERT:
			_chase(dt)
		State.SEARCH:
			_search(dt)


func _sway(rate: float, width: float) -> float:
	return sin(_head_clock * rate) * width


func _rejoin(dt: float) -> void:
	_pace.speed = maxf(_pose.speed, GuardTuning.PATROL_SPEED) * GuardTuning.REJOIN_HURRY
	if _walker.distance_to(_pose.position) > ARRIVED_REJOINING:
		_goal = _pose.position
		_look_goal = _sway(0.5, 0.35)
		return
	if _walker.close_in(_pose.position, _pose.facing, _pace, dt):
		state = State.PATROL


func _investigate(dt: float) -> void:
	if _state_time < GuardTuning.STARE_BEFORE_WALKING:
		_walker.face(last_known, 3.2 * dt)
		return
	if _walker.distance_to(last_known) > ARRIVED_AT_NOISE and _state_time < GuardTuning.GIVE_UP_WALKING:
		_goal = last_known
		return
	if not seeing:
		_unseen += dt
	_look_goal = _sway(1.3, 1.1)
	if _unseen > GuardTuning.CALM_AFTER:
		_become(State.REJOIN)


func _look_twice(dt: float) -> void:
	_unseen = 0.0 if seeing else _unseen + dt
	_walker.face(last_known, 6.0 * dt)
	var out_of_time := _state_time >= GuardTuning.DOUBLE_TAKE
	if out_of_time and seeing:
		_become(State.ALERT)
	elif out_of_time or _unseen >= GuardTuning.SLIP_AFTER:
		notice = GuardTuning.SLIP_NOTICE
		_become(State.CURIOUS)


func _chase(dt: float) -> void:
	_unseen = 0.0 if seeing else _unseen + dt
	if _unseen > GuardTuning.LOSE_AFTER:
		_become(State.SEARCH)
		return
	if seeing:
		_walker.face(last_known, 6.0 * dt)
	if _walker.distance_to(last_known) > ARRIVED_CHASING:
		_goal = last_known


func _search(dt: float) -> void:
	if _state_time > GuardTuning.SEARCH_FOR:
		notice = 0.0
		_become(State.REJOIN)
		return
	if _pause > 0.0:
		_pause -= dt
		_look_goal = _sway(1.6, 1.2)
		return
	if _walker.distance_to(last_known) >= ARRIVED_SEARCHING:
		_goal = last_known
		return
	_pause = SEARCH_PAUSE
	_pick_search_spot()


func _pick_search_spot() -> void:
	var angle := _rng.randf() * TAU
	var spread := 4.0 + _rng.randf() * 8.0
	var spot := _nav.nearest(Vector2(position.x + cos(angle) * spread, position.z + sin(angle) * spread))
	if spot != Vector2.INF:
		last_known = Vector3(spot.x, position.y, spot.y)
	_walker.forget_path()
