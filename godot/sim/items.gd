class_name Items

enum Kind { ROCK, BRICK, BOTTLE, TIN }

const NAMES: Array[String] = ["Rock", "Brick", "Bottle", "Tin"]
const NOTES: Array[String] = ["Flies furthest", "Heavy and loud", "Loudest, but shatters", "Bounces and rattles on"]
const SPEED: Array[float] = [17.0, 13.0, 15.0, 14.5]
const NOISE: Array[float] = [11.0, 17.0, 22.0, 13.0]
const BOUNCE: Array[float] = [0.38, 0.2, 0.1, 0.55]
const BREAKS: Array[bool] = [false, false, true, false]
const CARRY_LIMIT := 5
