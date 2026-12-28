class_name RoundPose
extends RefCounted

const WALKING := -1

var on_duty := false
var position := Vector3.ZERO
var facing := 0.0
var look := 0.0
var speed := 0.0
var travelled := 0.0
var stop := WALKING
var lap := 0

var heading: float:
	get:
		return facing + look
