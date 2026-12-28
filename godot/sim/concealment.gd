class_name Concealment
extends RefCounted

enum Part { BASE, CAMO, STANCE, MOTION, FOLIAGE, SHADE, WALL, SHEEP, ALARM }

const PART_COUNT := 9
const SHEEP_BELONG: Array[float] = [94.0, 84.0, 84.0, 72.0, 78.0, 44.0, 20.0]
const SHEEP_AMBLE := 1.3

var surface := Surface.Kind.GRASS
var lowness := 0.0
var speed := 0.0
var still_for := 0.0
var foliage := 0.0
var in_shade := false
var against_wall := false

var parts := PackedFloat32Array()


func _init() -> void:
	parts.resize(PART_COUNT)


func in_uniform(uniform: Uniforms.Id) -> float:
	parts.fill(0.0)
	parts[Part.BASE] = 5.0
	parts[Part.CAMO] = Uniforms.suits(uniform, surface)
	parts[Part.STANCE] = Stance.by_lowness(lowness, Vector3(0.0, 12.0, 25.0))
	parts[Part.MOTION] = -minf(45.0, speed * 7.0) if speed > 0.05 else 10.0 * clampf(still_for / 1.2, 0.0, 1.0)
	parts[Part.FOLIAGE] = foliage * Stance.by_lowness(lowness, Vector3(4.0, 20.0, 28.0))
	parts[Part.SHADE] = 8.0 + Uniforms.SHADE[uniform] if in_shade else 0.0
	parts[Part.WALL] = 8.0 if against_wall else 0.0
	return _total()


func as_sheep(alarmed: bool) -> float:
	parts.fill(0.0)
	parts[Part.SHEEP] = SHEEP_BELONG[surface]
	parts[Part.MOTION] = 3.0 if speed < 0.05 else -minf(40.0, maxf(0.0, speed - SHEEP_AMBLE) * 45.0)
	parts[Part.ALARM] = -45.0 if alarmed else 0.0
	return _total()


func _total() -> float:
	var sum := 0.0
	for part in parts:
		sum += part
	return clampf(sum, 0.0, 100.0)
