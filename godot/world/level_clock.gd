class_name LevelClock

const TICKS_PER_SECOND := 60
const TICK := 1.0 / TICKS_PER_SECOND
const TICKS_PER_MINUTE := TICKS_PER_SECOND * 60


static func text(tick: int) -> String:
	var minutes := tick / TICKS_PER_MINUTE
	var seconds := (tick / TICKS_PER_SECOND) % 60
	return "%02d:%02d+%02d" % [minutes, seconds, tick % TICKS_PER_SECOND]


static func parse(written: String) -> int:
	var pattern := RegEx.create_from_string("^(\\d+):(\\d{1,2})(?:\\+(\\d{1,2}))?$")
	var found := pattern.search(written.strip_edges())
	if not found:
		return -1
	var ticks := int(found.get_string(1)) * TICKS_PER_MINUTE + int(found.get_string(2)) * TICKS_PER_SECOND
	return ticks + int(found.get_string(3))


static func ticks(seconds: float) -> int:
	return roundi(seconds * TICKS_PER_SECOND)
