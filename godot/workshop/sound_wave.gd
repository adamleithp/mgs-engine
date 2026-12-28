class_name SoundWave
extends RefCounted

enum Filter { LOWPASS, HIGHPASS, BANDPASS }
enum Voice { SINE, TRIANGLE, SAW }

const RATE := 44100
const SILENCE := 0.0001
const LOUDEST := 0.9

var _samples := PackedFloat32Array()
var _random := SeededRandom.new(1)


func burst(filter: Filter, frequency: float, q: float, gain: float, length: float, delay := 0.0) -> SoundWave:
	var noise := PackedFloat32Array()
	for i in int(length * RATE):
		noise.append(_random.spread(2.0))
	return _pluck(_filtered(noise, filter, frequency, q), gain, 0.008, length, delay)


func tones(notes: Array[Vector2], voice: Voice, gain: float, length: float) -> SoundWave:
	for note in notes:
		var wave := PackedFloat32Array()
		for i in int(length * RATE):
			wave.append(_oscillate(voice, note.x * i / RATE))
		_pluck(wave, gain, 0.015, length, note.y)
	return self


func bleat(pitch: float) -> SoundWave:
	const LENGTH := 0.68
	var wave := PackedFloat32Array()
	var phase := 0.0
	for i in int(LENGTH * RATE):
		var t := float(i) / RATE
		phase += lerpf(pitch, pitch * 0.82, minf(1.0, t / 0.6)) / RATE
		wave.append(_oscillate(Voice.SAW, phase))
	wave = _filtered(wave, Filter.BANDPASS, 1150.0, 1.3)
	for i in wave.size():
		var t := float(i) / RATE
		var level := 0.2 * smoothstep(0.0, 0.05, t) * (1.0 - smoothstep(0.4, 0.66, t))
		wave[i] *= level * (1.0 + 0.45 * sin(TAU * 9.5 * t))
	_mix(wave, 0)
	return self


func wind(length: float) -> SoundWave:
	var noise := PackedFloat32Array()
	for i in int(length * RATE):
		noise.append(_random.spread(2.0))
	var blown := _filtered(noise + noise, Filter.LOWPASS, 420.0, 0.4)
	_mix(blown.slice(noise.size()), 0)
	return self


func save(path: String) -> float:
	var peak := 0.0
	for sample in _samples:
		peak = maxf(peak, absf(sample))
	var bytes := PackedByteArray()
	bytes.resize(_samples.size() * 2)
	for i in _samples.size():
		bytes.encode_s16(i * 2, roundi(_samples[i] / peak * LOUDEST * 32767.0))
	var stream := AudioStreamWAV.new()
	stream.format = AudioStreamWAV.FORMAT_16_BITS
	stream.mix_rate = RATE
	stream.data = bytes
	stream.save_to_wav(path)
	return peak / LOUDEST


func _pluck(wave: PackedFloat32Array, gain: float, attack: float, length: float, delay: float) -> SoundWave:
	for i in wave.size():
		var t := float(i) / RATE
		wave[i] *= gain * t / attack if t < attack else gain * pow(SILENCE / gain, (t - attack) / (length - attack))
	_mix(wave, int(delay * RATE))
	return self


func _mix(wave: PackedFloat32Array, from: int) -> void:
	if _samples.size() < from + wave.size():
		_samples.resize(from + wave.size())
	for i in wave.size():
		_samples[from + i] += wave[i]


static func _oscillate(voice: Voice, turns: float) -> float:
	var at := fposmod(turns, 1.0)
	match voice:
		Voice.TRIANGLE:
			return 1.0 - 4.0 * absf(fposmod(at + 0.25, 1.0) - 0.5)
		Voice.SAW:
			return 2.0 * fposmod(at + 0.5, 1.0) - 1.0
	return sin(at * TAU)


static func _filtered(wave: PackedFloat32Array, filter: Filter, frequency: float, q: float) -> PackedFloat32Array:
	var w := TAU * frequency / RATE
	var c := cos(w)
	var resonance := q if filter == Filter.BANDPASS else pow(10.0, q / 20.0)
	var alpha := sin(w) / (2.0 * resonance)
	var b := Vector3(alpha, 0.0, -alpha)
	if filter == Filter.LOWPASS:
		b = Vector3((1.0 - c) * 0.5, 1.0 - c, (1.0 - c) * 0.5)
	elif filter == Filter.HIGHPASS:
		b = Vector3((1.0 + c) * 0.5, -1.0 - c, (1.0 + c) * 0.5)
	var a0 := 1.0 + alpha
	b /= a0
	var a1 := -2.0 * c / a0
	var a2 := (1.0 - alpha) / a0
	var made := PackedFloat32Array()
	made.resize(wave.size())
	var x := Vector2.ZERO
	var y := Vector2.ZERO
	for i in wave.size():
		var out := b.x * wave[i] + b.y * x.x + b.z * x.y - a1 * y.x - a2 * y.y
		x = Vector2(wave[i], x.x)
		y = Vector2(out, y.x)
		made[i] = out
	return made
