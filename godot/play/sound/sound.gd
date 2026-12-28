class_name Sound
extends Node

const VOICES := 24
const HEADROOM := 1.25
const OUT := 0.7 * HEADROOM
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
const NAMES: Array[String] = [
	"step_grass", "step_leaves", "step_mud", "step_gravel", "step_rock", "step_concrete", "step_metal",
	"impact_rock", "impact_brick", "impact_bottle", "impact_tin",
	"thud", "cloth", "tick", "whoosh", "bleat",
	"sense_on", "sense_off", "curious", "alert", "close_call", "slipped", "calm", "reached",
]

var _clips: Dictionary[String, AudioStream] = {}
var _effects := AudioStreamPlayer.new()
var _wind := AudioStreamPlayer.new()
var _time := 0.0


func _init() -> void:
	for name in NAMES:
		_clips[name] = load("res://play/sounds/%s.wav" % name)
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
	var voices := _effects.get_stream_playback() as AudioStreamPlaybackPolyphonic
	voices.play_stream(_clips[name], 0.0, linear_to_db(volume * OUT), randf_range(1.0 - WAVERS, 1.0 + WAVERS) if _varies(name) else 1.0)


func step(surface: Surface.Kind, heard: float) -> void:
	play(BY_SURFACE[surface], minf(0.5, 0.03 + heard * 0.022))


func impact(kind: Items.Kind, near: float, hard: float) -> void:
	play(BY_ITEM[kind], near * (0.25 + 0.75 * hard))


func thud(strength: float) -> void:
	play("thud", minf(0.8, strength))


static func _varies(name: String) -> bool:
	return name.begins_with("step") or name.begins_with("impact") or name == "cloth" or name == "bleat"
