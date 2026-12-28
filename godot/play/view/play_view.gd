class_name PlayView
extends Node3D

const INSIDE_BODY := 0.5
const CASTS_INTO_VIEW := 14.0
const FEET_MATTER := 24.0
const REACH := 1.7
const CHEST := Vector3(0.0, 0.9, 0.0)
const SHEEP_GIRTH := 1.1
const GUARD_GIRTH := 0.55

var puffs := Puffs.new()
var sense := SenseView.new()
var player_at := Trail.new()
var guards_at: Array[Trail] = []

var _sim: Sim
var _stage: LevelView
var _rig: CameraRig
var _footing: Footing
var _scout := Character.scout()
var _clothing: Clothing
var _sheep := SheepSuit.new()
var _guards: Array[Character] = []
var _hands: Array[MeshInstance3D] = []
var _items := ItemsView.new()
var _arc: ArcView
var _ring := ThreatRing.new()


func _init(sim: Sim, stage: LevelView, rig: CameraRig) -> void:
	_sim = sim
	_stage = stage
	_rig = rig
	_footing = Footing.new(sim.physics)
	_clothing = Clothing.new(_scout.material, sim.camouflage.uniform)
	_arc = ArcView.new(sim.level)
	_scout.add_child(_sheep)
	for kind: Items.Kind in Items.Kind.values():
		var item := ItemModels.of(kind)
		item.hide()
		_hands.append(item)
		_scout.add_child(item)
	for part: Node3D in [_scout, _items, _arc, _ring, puffs, sense]:
		add_child(part)
	for guard in sim.guards:
		var body := Character.guard()
		body.glow_through(sense.glow)
		_guards.append(body)
		guards_at.append(Trail.new())
		add_child(body)
	restart()


func restart() -> void:
	var player := _sim.player
	player_at.jump(player.position, player.facing, player.lowness)
	_scout.rest()
	_clothing.dress(_sim.camouflage.uniform)
	for i in _guards.size():
		guards_at[i].jump(_sim.guards[i].position, _sim.guards[i].facing)
		_guards[i].rest()


func leave() -> void:
	for body in _guards.size() + 1:
		_stage.part(body, Vector3.ZERO, 0.0)


func wear(uniform: Uniforms.Id) -> void:
	_clothing.change(uniform)


func note_tick() -> void:
	var player := _sim.player
	player_at.note(player.position, player.facing, player.lowness, player.gait)
	for i in _guards.size():
		var guard := _sim.guards[i]
		guards_at[i].note(guard.position, guard.facing, 0.0, guard.gait)


func update(of_tick: float, world_dt: float, real_dt: float) -> void:
	player_at.sample(of_tick)
	for trail in guards_at:
		trail.sample(of_tick)
	var at := player_at.position
	_rig.aiming = _sim.throwing.busy()
	_rig.follow(_sim.player, at, real_dt)
	var eye := _rig.position
	_update_scout(world_dt, real_dt)
	_update_guards(eye, world_dt)
	_scout.visible = eye.distance_to(at + Vector3.UP * _sim.player.height() * 0.75) > INSIDE_BODY
	_ring.update(_sim.player.sneaking(), at, _sim.guards, guards_at, world_dt)
	_items.update(_sim.throwing, eye, player_at.behind, world_dt)
	_arc.update(_sim.throwing, _rig.yaw, _rig.pitch, eye, real_dt)
	sense.update(real_dt)
	_stage.look_from(eye)


func _update_scout(world_dt: float, real_dt: float) -> void:
	var player := _sim.player
	var throwing := _sim.throwing
	_scout.update(Posture.new().of_player(_sim, player_at, _rig.yaw, _rig.pitch), _footing, world_dt)
	_clothing.update(real_dt)
	_scout.hold(_hands[throwing.in_hand()] if throwing.in_hand() >= 0 else null)
	_sheep.update(_sim.disguise, _scout.solver.bones, player_at.gait, player.speed(), world_dt)
	_stage.part(0, player_at.position, SHEEP_GIRTH if _sim.disguise.worn else lerpf(0.5, 0.85, player_at.lowness * 0.5))


func _update_guards(eye: Vector3, dt: float) -> void:
	var edges := _rig.get_frustum()
	for i in _guards.size():
		var guard := _sim.guards[i]
		var body := _guards[i]
		var at := guards_at[i].position
		_stage.part(i + 1, at, GUARD_GIRTH if guard.present else 0.0)
		var away := Flat.distance(at, eye)
		body.visible = guard.present and (away < CASTS_INTO_VIEW or _in_sight(edges, at + CHEST))
		if not body.visible:
			body.rest()
			continue
		body.set_known(guard.known)
		body.update(Posture.new().of_guard(guard, guards_at[i], player_at.position), _footing if away < FEET_MATTER else null, dt)


static func _in_sight(edges: Array[Plane], at: Vector3) -> bool:
	for edge in edges:
		if edge.distance_to(at) > REACH:
			return false
	return true
