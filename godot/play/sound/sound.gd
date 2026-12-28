class_name Sound
extends Node

const VOICES := 24
const OUT := 0.7
const WIND := 0.05
const GUST := 0.03
const GUSTS_EVERY := 9.1
const WAVERS := 0.12
const BY_SURFACE: Dictionary[Surface.Kind, String] = {
	Surface.Kind.GRASS: "step_grass",
	Surface.Kind.LEAVES: "step_leaves",
	Surface.Kind.MUD: "step_mud",
	Surface.Kind.GRAVEL: "step_gravel",
	Surface.Kind.ROCK: "step_rock",
	Surface.Kind.CONCRETE: "step_concrete",
	Surface.Kind.METAL: "step_metal",
}
const BY_ITEM: Array[String] = ["impact_rock", "impact_brick", "impact_bottle", "impact_tin"]
const LOUDEST: Dictionary[String, float] = {
	step_grass = 0.58, step_leaves = 1.335, step_mud = 0.247, step_gravel = 0.668, step_rock = 0.499, step_concrete = 0.347, step_metal = 0.314,
	impact_rock = 0.225, impact_brick = 0.275, impact_bottle = 0.934, impact_tin = 0.298,
	thud = 0.222, cloth = 0.087, tick = 0.03, whoosh = 0.071, bleat = 0.282,
	sense_on = 0.338, sense_off = 0.326, curious = 0.153, alert = 0.214, close_call = 0.379, slipped = 0.129, calm = 0.093, reached = 0.169,
}

var _clips: Dictionary[String, Clip] = {}
var _effects := AudioStreamPlayer.new()
var _wind := AudioStreamPlayer.new()
var _time := 0.0


func _init() -> void:
	for name in LOUDEST:
		_clips[name] = Clip.new(name, LOUDEST[name])
	var voices := AudioStreamPolyphonic.new()
	voices.polyphony = VOICES
	_effects.stream = voices
	_wind.stream = preload("res://play/sounds/wind.wav")
	add_child(_effects)
	add_child(_wind)


func _ready() -> void:
	_effects.play()
	_wind.play()


func _process(delta: float) -> void:
	_time += delta
	_wind.volume_linear = (WIND + GUST * sin(TAU * _time / GUSTS_EVERY)) * OUT


func hush(quiet: bool) -> void:
	_wind.stream_paused = quiet


func play(name: String, volume := 1.0) -> void:
	var clip := _clips[name]
	var voices := _effects.get_stream_playback() as AudioStreamPlaybackPolyphonic
	voices.play_stream(clip.stream, 0.0, linear_to_db(volume * clip.level * OUT), randf_range(1.0 - WAVERS, 1.0 + WAVERS) if _varies(name) else 1.0)


func step(surface: Surface.Kind, heard: float) -> void:
	play(BY_SURFACE[surface], minf(0.5, 0.03 + heard * 0.022))


func impact(kind: Items.Kind, near: float, hard: float) -> void:
	play(BY_ITEM[kind], near * (0.25 + 0.75 * hard))


func thud(strength: float) -> void:
	play("thud", minf(0.8, strength))


static func _varies(name: String) -> bool:
	return name.begins_with("step") or name.begins_with("impact") or name == "cloth" or name == "bleat"
