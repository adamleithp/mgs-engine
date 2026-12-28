class_name Disturbance
extends RefCounted

enum Source { PLAYER, OBJECT, BLEAT }

const DIVE_LOUDNESS := 7.0
const LOUDEST_LANDING := 16.0

var position: Vector3
var radius: float
var source: Source


func _init(at: Vector3, carries: float, from: Source) -> void:
	position = at
	radius = carries
	source = from


static func of(event: SimEvent, player: Vector3, muffled: bool) -> Disturbance:
	match event.type:
		SimEvent.Type.STEP:
			return _by_player(player, muffled, event.heard)
		SimEvent.Type.LAND:
			return _by_player(player, muffled, minf(LOUDEST_LANDING, 2.0 + event.speed))
		SimEvent.Type.DIVE:
			return _by_player(player, muffled, DIVE_LOUDNESS)
		SimEvent.Type.BLEAT:
			return Disturbance.new(player, Disguise.BLEAT_HEARD, Source.BLEAT)
		SimEvent.Type.IMPACT:
			return Disturbance.new(event.position, event.heard, Source.OBJECT)
	return null


static func _by_player(at: Vector3, muffled: bool, carries: float) -> Disturbance:
	return null if muffled or carries <= 0.0 else Disturbance.new(at, carries, Source.PLAYER)
