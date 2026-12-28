class_name Target
extends RefCounted

const LYING_BELOW := 1.5

var position := Vector3.ZERO
var hidden := 0.0
var outline := PackedVector3Array([Vector3.ZERO, Vector3.ZERO, Vector3.ZERO])


func follow(player: Player, how_hidden: float) -> void:
	position = player.position
	hidden = how_hidden
	if player.lowness > LYING_BELOW:
		var along := Flat.heading(player.facing) * 0.6
		outline[0] = position + along + Vector3.UP * 0.36
		outline[1] = position + Vector3.UP * 0.3
		outline[2] = position - along + Vector3.UP * 0.24
		return
	var height := player.height()
	outline[0] = position + Vector3.UP * (height - 0.12)
	outline[1] = position + Vector3.UP * height * 0.68
	outline[2] = position + Vector3.UP * height * 0.35
