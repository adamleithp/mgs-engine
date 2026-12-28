shader_type spatial;
render_mode cull_disabled, world_vertex_coords;

#include "wind.gdshaderinc"

uniform sampler2D heights : filter_nearest;
uniform sampler2D density : filter_linear;
uniform float half_size;
uniform float spacing = 0.4;
uniform float reach = 60.0;
uniform float stiffness = 0.07;
uniform float seed = 1.0;
uniform int crop = 0;

const float SUNK = 0.03;

float scatter(vec2 p, float salt) {
	vec3 q = fract(vec3(p.xyx) * 0.1031 + salt * 0.137);
	q += dot(q, q.yzx + 33.33);
	return fract((q.x + q.y) * q.z);
}

float ground(vec2 p) {
	ivec2 most = textureSize(heights, 0) - 1;
	vec2 at = clamp((p + half_size) / (2.0 * half_size), 0.0, 0.99999) * vec2(most);
	ivec2 cell = ivec2(at);
	vec2 part = at - vec2(cell);
	float right = texelFetch(heights, cell + ivec2(1, 0), 0).r;
	float below = texelFetch(heights, cell + ivec2(0, 1), 0).r;
	if (part.x + part.y < 1.0) {
		float near = texelFetch(heights, cell, 0).r;
		return near + (right - near) * part.x + (below - near) * part.y;
	}
	float far = texelFetch(heights, cell + ivec2(1, 1), 0).r;
	return far + (below - far) * (1.0 - part.x) + (right - far) * (1.0 - part.y);
}

void vertex() {
	vec2 cell = MODEL_MATRIX[3].xz;
	vec3 blade = VERTEX - MODEL_MATRIX[3].xyz;
	vec2 spot = cell + (vec2(scatter(cell, seed), scatter(cell, seed + 1.0)) - 0.5) * spacing;
	vec4 cover = textureLod(density, (spot + half_size) / (2.0 * half_size), 0.0);
	float thick = cover[crop];
	float size = 0.8 + scatter(cell, seed + 2.0) * 0.45;
	float away = distance(spot, CAMERA_POSITION_WORLD.xz) / reach;
	float grown = step(scatter(cell, seed + 3.0), thick) * (1.0 - smoothstep(0.7, 1.0, away));
	float yaw = scatter(cell, seed + 4.0) * TAU;
	blade.xz = mat2(vec2(cos(yaw), -sin(yaw)), vec2(sin(yaw), cos(yaw))) * blade.xz;
	blade *= size * grown * vec3(1.0, mix(0.6, 1.0, thick), 1.0);
	vec3 root = vec3(spot.x, ground(spot) - SUNK, spot.y);
	vec3 at = gusted(root + blade, root, blade.y, stiffness, TIME);
	VERTEX = parted(at, root, blade.y);
	NORMAL = vec3(0.0, 1.0, 0.0);
}

void fragment() {
	ALBEDO = COLOR.rgb;
	NORMAL = normalize((VIEW_MATRIX * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
	ROUGHNESS = 1.0;
	SPECULAR = 0.1;
}
