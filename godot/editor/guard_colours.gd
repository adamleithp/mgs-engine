class_name GuardColours

const WHEEL: Array[Color] = [
	Color("5cc8c2"),
	Color("f08a5d"),
	Color("b79bf0"),
	Color("a9d158"),
	Color("f27ba5"),
	Color("6ea8f7"),
	Color("e6cf5a"),
	Color("7be0a0"),
]


static func of(level: Level, guard: GuardPost) -> Color:
	return WHEEL[maxi(0, level.guards.find(guard)) % WHEEL.size()]
