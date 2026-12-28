extends SceneTree

const LOW := SoundWave.Filter.LOWPASS
const HIGH := SoundWave.Filter.HIGHPASS
const BAND := SoundWave.Filter.BANDPASS
const SINE := SoundWave.Voice.SINE
const TRIANGLE := SoundWave.Voice.TRIANGLE
const SAW := SoundWave.Voice.SAW


func _init() -> void:
	_save_steps()
	_save_impacts()
	_save_body()
	_save_moods()
	_save("wind", SoundWave.new().wind(4.0))
	quit()


func _save_steps() -> void:
	_save("step_grass", _step(BAND, 1500.0, 0.6, 0.13))
	_save("step_leaves", _step(HIGH, 2300.0, 0.5, 0.17).burst(HIGH, 2990.0, 0.5, 0.5, 0.136, 0.045))
	_save("step_mud", _step(LOW, 480.0, 1.4, 0.16))
	_save("step_gravel", _step(BAND, 2800.0, 0.9, 0.12).burst(BAND, 3640.0, 0.9, 0.5, 0.096, 0.045))
	_save("step_rock", _step(BAND, 900.0, 0.9, 0.08))
	_save("step_concrete", _step(BAND, 700.0, 1.0, 0.07))
	_save("step_metal", _step(BAND, 1200.0, 6.0, 0.2))


func _step(filter: SoundWave.Filter, frequency: float, q: float, length: float) -> SoundWave:
	return SoundWave.new().burst(filter, frequency, q, 1.0, length).burst(LOW, 130.0, 0.8, 1.1, 0.09)


func _save_impacts() -> void:
	_save("impact_rock", SoundWave.new().burst(BAND, 1300.0, 3.0, 0.7, 0.07).burst(LOW, 320.0, 1.0, 0.6, 0.1))
	_save("impact_brick", SoundWave.new().burst(LOW, 260.0, 1.2, 0.95, 0.17).burst(BAND, 950.0, 1.6, 0.6, 0.1))
	var shards: Array[Vector2] = [Vector2(2637.0, 0.0), Vector2(3520.0, 0.02), Vector2(4186.0, 0.05), Vector2(3136.0, 0.09)]
	_save("impact_bottle", SoundWave.new().burst(HIGH, 4200.0, 1.0, 0.6, 0.28).tones(shards, TRIANGLE, 0.09, 0.22))
	var ring: Array[Vector2] = [Vector2(830.0, 0.0), Vector2(1245.0, 0.0), Vector2(2090.0, 0.008)]
	_save("impact_tin", SoundWave.new().tones(ring, TRIANGLE, 0.13, 0.2))


func _save_body() -> void:
	_save("thud", SoundWave.new().burst(LOW, 170.0, 1.0, 1.0, 0.22).burst(BAND, 900.0, 0.5, 0.4, 0.16))
	_save("cloth", SoundWave.new().burst(BAND, 2600.0, 0.7, 0.13, 0.2).burst(BAND, 1800.0, 0.7, 0.1, 0.18, 0.13))
	_save("tick", SoundWave.new().burst(BAND, 3200.0, 2.0, 0.07, 0.04))
	_save("whoosh", SoundWave.new().burst(BAND, 1100.0, 1.4, 0.2, 0.16).burst(BAND, 2100.0, 1.2, 0.1, 0.12, 0.05))
	_save("bleat", SoundWave.new().bleat(335.0))


func _save_moods() -> void:
	_save("sense_on", _notes([98.0, 0.0, 147.0, 0.03], SINE, 0.2, 0.5).burst(BAND, 700.0, 1.5, 0.12, 0.3))
	_save("sense_off", _notes([147.0, 0.0, 98.0, 0.03], SINE, 0.2, 0.5).burst(BAND, 400.0, 1.5, 0.12, 0.3))
	_save("curious", _notes([233.0, 0.0, 247.0, 0.16], TRIANGLE, 0.13, 0.5))
	var alarm := _notes([110.0, 0.0, 116.5, 0.0, 165.0, 0.13, 174.6, 0.13, 98.0, 0.28], SAW, 0.075, 0.9)
	_save("alert", alarm.burst(LOW, 170.0, 1.0, 0.5, 0.22).burst(BAND, 900.0, 0.5, 0.2, 0.16))
	var pang := _notes([740.0, 0.0, 784.0, 0.02, 92.0, 0.0, 92.0, 0.42, 87.0, 0.84], TRIANGLE, 0.15, 0.7)
	_save("close_call", pang.burst(BAND, 520.0, 0.8, 0.22, 0.9))
	_save("slipped", _notes([294.0, 0.0, 220.0, 0.14], SINE, 0.11, 0.6))
	_save("calm", _notes([330.0, 0.0, 247.0, 0.2], SINE, 0.08, 0.7))
	_save("reached", _notes([196.0, 0.0, 294.0, 0.16, 392.0, 0.32, 494.0, 0.5], TRIANGLE, 0.11, 1.4))


func _notes(pitch_then_delay: Array[float], voice: SoundWave.Voice, gain: float, length: float) -> SoundWave:
	var notes: Array[Vector2] = []
	for i in range(0, pitch_then_delay.size(), 2):
		notes.append(Vector2(pitch_then_delay[i], pitch_then_delay[i + 1]))
	return SoundWave.new().tones(notes, voice, gain, length)


func _save(name: String, wave: SoundWave) -> void:
	print("%s %.3f" % [name, wave.save("res://play/sounds/%s.wav" % name)])
