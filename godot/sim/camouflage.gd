class_name Camouflage
extends RefCounted

const DIAL_RATE := 7.0

var hidden := 0.0
var uniform := Uniforms.Id.FIELDCOAT
var here := Concealment.new()

var _level: Level
var _canopies: Array[Canopy]
var _physics: PhysicsWorld
var _player: Player
var _disguise: Disguise
var _events: SimEvents
var _imagined := Concealment.new()


func _init(level: Level, physics: PhysicsWorld, player: Player, disguise: Disguise, events: SimEvents) -> void:
	_level = level
	_canopies = level.canopies()
	_physics = physics
	_player = player
	_disguise = disguise
	_events = events


func reset() -> void:
	hidden = _read(false)


func step(on_edge: bool, dt: float) -> void:
	hidden = Flat.damp(hidden, _read(on_edge), DIAL_RATE, dt)


func wear(next: Uniforms.Id) -> void:
	if next == uniform:
		return
	uniform = next
	_events.add(SimEvent.Type.UNIFORM)


func previews() -> PackedFloat32Array:
	_look_around(_imagined)
	var values := PackedFloat32Array()
	for id: Uniforms.Id in Uniforms.Id.values():
		values.append(_imagined.in_uniform(id))
	return values


func seen_from() -> float:
	return Sight.distance(hidden)


func _read(on_edge: bool) -> float:
	_look_around(here)
	if not _disguise.convincing():
		return here.in_uniform(uniform)
	here.surface = _player.surface
	return here.as_sheep(on_edge)


func _look_around(scene: Concealment) -> void:
	var at := _player.position
	var cover := _player.cover()
	scene.surface = _player.backdrop()
	scene.lowness = _player.lowness
	scene.speed = _player.speed()
	scene.still_for = _player.still_for
	scene.foliage = _level.foliage(at.x, at.z)
	scene.in_shade = _in_shade()
	scene.against_wall = cover != null and cover.pressed()


func _in_shade() -> bool:
	var chest := _player.position + Vector3.UP * maxf(0.3, _player.height() * 0.6)
	var sun := _level.sun
	for canopy in _canopies:
		var to_canopy := canopy.position - chest
		var along := to_canopy.dot(sun)
		if along > 0.0 and to_canopy.length_squared() - along * along < canopy.radius * canopy.radius:
			return true
	return _physics.shaded(chest, sun)
