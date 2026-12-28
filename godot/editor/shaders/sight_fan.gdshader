shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled, fog_disabled, depth_draw_never, depth_test_disabled, skip_vertex_transform;

#include "res://view/shaders/ground.gdshaderinc"

uniform vec3 colour : source_color;
uniform sampler2D seen : filter_linear;
uniform vec3 watcher;
uniform float heading;
uniform float reach;
uniform float periphery;
uniform float focus;
uniform float side_reach;
uniform float strength = 1.0;

const float LIFT = 0.08;

varying vec2 polar;

void vertex() {
	polar = UV;
	float angle = heading + (UV.x * 2.0 - 1.0) * periphery;
	vec2 at = watcher.xz + vec2(sin(angle), cos(angle)) * UV.y * reach;
	float level = abs(at.x) < half_size && abs(at.y) < half_size ? ground(at) : watcher.y;
	VERTEX = (VIEW_MATRIX * vec4(at.x, level + LIFT, at.y, 1.0)).xyz;
}

void fragment() {
	float off = abs(polar.x * 2.0 - 1.0) * periphery;
	float limit = off > focus ? side_reach : 1.0;
	if (polar.y > limit) {
		discard;
	}
	float clear = smoothstep(0.35, 0.65, texture(seen, polar).r);
	float rim = 1.0 - smoothstep(0.0, 1.5, (limit - polar.y) / fwidth(polar.y));
	float near = 1.0 - polar.y / limit;
	ALBEDO = colour;
	ALPHA = strength * mix(0.05, 0.2 + 0.28 * near, clear) + strength * rim * mix(0.12, 0.7, clear);
}
