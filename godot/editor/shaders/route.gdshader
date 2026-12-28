shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled, fog_disabled, depth_draw_never, depth_test_disabled, skip_vertex_transform;

uniform float width = 2.2;

const float DESIGNED_FOR = 900.0;
uniform float strength = 0.9;
uniform float dash = 0.0;

varying float along;

vec3 linear(vec3 srgb) {
	return mix(pow((srgb + 0.055) / 1.055, vec3(2.4)), srgb / 12.92, lessThan(srgb, vec3(0.04045)));
}

void vertex() {
	along = UV.x;
	vec4 here = PROJECTION_MATRIX * VIEW_MATRIX * vec4(VERTEX, 1.0);
	vec4 ahead = PROJECTION_MATRIX * VIEW_MATRIX * vec4(VERTEX + NORMAL * 0.1, 1.0);
	vec2 way = (ahead.xy / ahead.w - here.xy / here.w) * VIEWPORT_SIZE;
	vec2 side = length(way) > 0.0001 ? normalize(vec2(-way.y, way.x)) : vec2(0.0);
	here.xy += side * UV.y * width * 2.0 * (VIEWPORT_SIZE.y / DESIGNED_FOR) / VIEWPORT_SIZE * here.w;
	POSITION = here;
}

void fragment() {
	float gap = dash > 0.0 ? smoothstep(0.45, 0.55, abs(fract(along / dash) - 0.5) * 2.0) : 0.0;
	ALBEDO = linear(COLOR.rgb);
	ALPHA = COLOR.a * strength * (1.0 - gap);
}
