@abstract
class_name Activity
extends RefCounted

enum Mode { GROUND, AIR, COVER, VAULT, DIVE, ROLL }


@abstract func mode(body: Body) -> Mode


@abstract func step(body: Body, command: Command, hands: Command.Hands, dt: float) -> Activity


func takes_presses() -> bool:
	return false
