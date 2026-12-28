class_name Target
extends RefCounted

var position := Vector3.ZERO
var hidden := 0.0
var outline := PackedVector3Array([Vector3.ZERO, Vector3.ZERO, Vector3.ZERO])


func follow(player: Player, how_hidden: float) -> void:
	position = player.position
	hidden = how_hidden
	var up := Silhouette.heights(player.lowness)
	var along := Flat.heading(player.facing) * Silhouette.LYING_REACH if Silhouette.lies(player.lowness) else Vector3.ZERO
	outline[0] = position + along + Vector3.UP * up.x
	outline[1] = position + Vector3.UP * up.y
	outline[2] = position - along + Vector3.UP * up.z
