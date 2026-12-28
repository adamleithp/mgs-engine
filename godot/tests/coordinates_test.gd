extends TestCase


func test_every_metre_reads_back_to_itself() -> void:
	var half := 70.0
	for x in range(-70, 70):
		for z in range(-70, 70):
			var middle := Vector2(x + 0.5, z + 0.5)
			var written := GridRef.square_and_metre(half, middle)
			if GridRef.parse(half, written) != middle:
				failures.append("%s came back as %s, not %s" % [written, GridRef.parse(half, written), middle])
				return


func test_a_reference_reads_with_or_without_the_level() -> void:
	same(GridRef.parse(70.0, "MV-G7.42"), Vector2(-5.5, -7.5), "with the level")
	same(GridRef.parse(70.0, "g7.42"), Vector2(-5.5, -7.5), "without it")
	same(GridRef.parse(70.0, "G7"), Vector2(-5.0, -5.0), "a square alone means its middle")


func test_places_off_the_map_are_refused() -> void:
	for written: String in ["Z9.11", "G15", "G0.11", "hello", ""]:
		check(not GridRef.parse(70.0, written).is_finite(), "%s should not be a place" % written)


func test_columns_carry_on_after_z() -> void:
	same(GridRef.column(25), "Z", "the last single letter")
	same(GridRef.column(26), "AA", "the first pair")


func test_the_clock_reads_back_every_frame() -> void:
	for tick in range(0, 14400, 7):
		if LevelClock.parse(LevelClock.text(tick)) != tick:
			failures.append("%s came back as %d" % [LevelClock.text(tick), LevelClock.parse(LevelClock.text(tick))])
			return
	same(LevelClock.parse("01:23"), 4980, "frames may be left out")
	same(LevelClock.parse("soon"), -1, "words are not times")
