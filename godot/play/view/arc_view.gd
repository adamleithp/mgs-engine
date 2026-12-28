class_name ArcView
extends Node3D

const PRIORITY := 125
const DOTS := 44
const RING_STEPS := 72
const MARCH := 1.1
const LINE := Color("fff3d0")

var _level: Level
var _dots := MultiMesh.new()
var _mark := MeshInstance3D.new()
var _heard := MeshInstance3D.new()
var _earshot := ImmediateMesh.new()
var _marching := 0.0


func _init(level: Level) -> void:
	_level = level
	var dot := SphereMesh.new()
	dot.radius = 1.0
	dot.height = 2.0
	dot.radial_segments = 10
	dot.rings = 5
	_dots.transform_format = MultiMesh.TRANSFORM_3D
	_dots.mesh = dot
	_dots.instance_count = DOTS
	_dots.custom_aabb = AABB(Vector3.ONE * -500.0, Vector3.ONE * 1000.0)
	var path := MultiMeshInstance3D.new()
	path.multimesh = _dots
	var circle := TorusMesh.new()
	circle.inner_radius = 0.2
	circle.outer_radius = 0.27
	circle.rings = 40
	circle.ring_segments = 4
	_mark.mesh = circle
	_heard.mesh = _earshot
	_draw_in(path, 0.95)
	_draw_in(_mark, 0.95)
	_draw_in(_heard, 0.5)
	visible = false


func update(throwing: Throwing, yaw: float, pitch: float, eye: Vector3, dt: float) -> void:
	visible = throwing.aiming()
	if not visible:
		return
	_marching = fposmod(_marching + dt * MARCH, 1.0)
	var arc := throwing.predict(yaw, pitch, LevelClock.TICK)
	_draw_path(arc.points, eye, throwing.drawn())
	_mark.visible = arc.lands
	_heard.visible = arc.lands
	if arc.lands:
		_draw_mark(arc, eye, throwing.drawn())
		_draw_earshot(arc.mark(), arc.heard, eye)


func _draw_in(part: GeometryInstance3D, opacity: float) -> void:
	var ink := StandardMaterial3D.new()
	ink.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	ink.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	ink.cull_mode = BaseMaterial3D.CULL_DISABLED
	ink.no_depth_test = true
	ink.disable_fog = true
	ink.render_priority = PRIORITY
	ink.albedo_color = Color(LINE, opacity)
	part.material_override = ink
	part.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(part)


func _draw_path(points: PackedVector3Array, eye: Vector3, ready: float) -> void:
	var total := 0.0
	for i in range(1, points.size()):
		total += points[i].distance_to(points[i - 1])
	var k := 1
	var reached := 0.0
	var stretch := points[1].distance_to(points[0])
	for i in DOTS:
		var along := (i + _marching) / DOTS * total
		while k < points.size() - 1 and reached + stretch < along:
			reached += stretch
			k += 1
			stretch = points[k].distance_to(points[k - 1])
		var at := points[k - 1].lerp(points[k], (along - reached) / maxf(1e-6, stretch))
		var size := (0.008 + at.distance_to(eye) * 0.0026) * minf(1.0, along / 0.8) * ready
		_dots.set_instance_transform(i, Transform3D(Basis.from_scale(Vector3.ONE * maxf(size, 1e-5)), at))


func _draw_mark(arc: ThrowArc, eye: Vector3, ready: float) -> void:
	var at := arc.mark() - arc.normal * 0.03
	var size := maxf(1.0, at.distance_to(eye) * 0.08) * maxf(ready, 0.001)
	_mark.transform = Transform3D(Basis(Quaternion(Vector3.UP, arc.normal)).scaled(Vector3.ONE * size), at)


func _draw_earshot(at: Vector3, radius: float, eye: Vector3) -> void:
	_earshot.clear_surfaces()
	_earshot.surface_begin(Mesh.PRIMITIVE_TRIANGLE_STRIP)
	for i in RING_STEPS + 1:
		var out := Flat.heading(TAU * i / RING_STEPS)
		var on := at + out * radius
		on.y = _level.height(on.x, on.z) + 0.12
		var half := 0.03 + Flat.distance(on, eye) * 0.0025
		_earshot.surface_add_vertex(on - out * half)
		_earshot.surface_add_vertex(on + out * half + Vector3.UP * half)
	_earshot.surface_end()
