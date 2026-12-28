class_name Reactions
extends RefCounted

const HEARD_ACROSS := 45.0
const DIVE_CHEST := 0.45
const CHIPS_ABOVE := 5.0
const SHARDS := 22
const DEBRIS: Array[Color] = [Color("8f8b80"), Color("a4553a"), Color("9cc7a2"), Color("c3c0b4")]
const CHIPS: Array[int] = [0, 7, 0, 0]

var _sim: Sim
var _view: PlayView
var _rig: CameraRig
var _hud: Hud
var _sound: Sound


func _init(sim: Sim, view: PlayView, rig: CameraRig, hud: Hud, sound: Sound) -> void:
	_sim = sim
	_view = view
	_rig = rig
	_hud = hud
	_sound = sound


func react(event: SimEvent) -> void:
	match event.type:
		SimEvent.Type.STEP:
			_sound.step(event.surface as Surface.Kind, event.heard)
		SimEvent.Type.LAND:
			_land(event.speed)
		SimEvent.Type.DIVE, SimEvent.Type.ROLL, SimEvent.Type.TRAVERSE:
			_sound.play("cloth")
		SimEvent.Type.NO_HEADROOM:
			_hud.say("No room to get up", 1.1)
		SimEvent.Type.NO_FLOOR_ROOM:
			_hud.say("No room to lie down", 1.1)
		SimEvent.Type.AIM, SimEvent.Type.PICKUP:
			_sound.play("tick")
		SimEvent.Type.THROW:
			_sound.play("whoosh")
		SimEvent.Type.FULL:
			_hud.say("You can't carry more %ss" % Items.NAMES[event.item].to_lower())
		SimEvent.Type.EMPTY:
			_hud.say("No %ss. Look for a glint on the ground." % Items.NAMES[event.item].to_lower(), 2.4)
		SimEvent.Type.IMPACT:
			_strike(event)
		SimEvent.Type.UNIFORM:
			_view.wear(_sim.camouflage.uniform)
			_sound.play("cloth")
		SimEvent.Type.DISGUISE_ON, SimEvent.Type.DISGUISE_OFF:
			_sound.play("cloth")
			_view.puffs.wool(_sim.player.position + Vector3.UP * 0.8, 14)
		SimEvent.Type.BLEAT:
			_sound.play("bleat")
		_:
			_notice(event.type)


func _notice(type: SimEvent.Type) -> void:
	match type:
		SimEvent.Type.CURIOUS:
			_sound.play("curious")
		SimEvent.Type.DOUBLE_TAKE:
			_sound.play("close_call")
			_rig.bump(0.35)
			_hud.say("Nearly caught. Dive or hide!", 1.6)
		SimEvent.Type.SLIPPED:
			_sound.play("slipped")
			_hud.say("Must have been nothing")
		SimEvent.Type.ALERT:
			_sound.play("alert")
			_hud.say("Spotted")
		SimEvent.Type.LOST:
			_hud.say("They have lost you")
		SimEvent.Type.CALM:
			_sound.play("calm")
		SimEvent.Type.REACHED:
			_sound.play("reached")


func _land(speed: float) -> void:
	var player := _sim.player
	var ahead := DIVE_CHEST if player.dive() else 0.0
	_sound.thud(speed * 0.06)
	_view.puffs.dust(player.position + Flat.heading(player.facing) * ahead + Vector3.UP * 0.1, minf(16.0, 3.0 + speed * 2.0))
	_rig.bump(minf(1.0, speed * 0.09))


func _strike(impact: SimEvent) -> void:
	var near := maxf(0.12, 1.0 - Flat.distance(_sim.player.position, impact.position) / HEARD_ACROSS)
	_sound.impact(impact.item, near, minf(1.0, impact.speed / 9.0))
	if impact.broke:
		_view.puffs.chips(impact.position, SHARDS, DEBRIS[impact.item])
		return
	_view.puffs.dust(impact.position, minf(9.0, 2.0 + impact.speed))
	if impact.speed > CHIPS_ABOVE:
		_view.puffs.chips(impact.position, CHIPS[impact.item], DEBRIS[impact.item])
