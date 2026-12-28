shader_type spatial;
render_mode cull_disabled, world_vertex_coords;

#include "wind.gdshaderinc"

uniform sampler2D sprite : source_color, filter_linear_mipmap;
uniform float stiffness = 0.03;
uniform float cut = 0.4;
uniform float yields = 1.0;

varying vec3 outward;

void vertex() {
	vec3 root = MODEL_MATRIX[3].xyz;
	float clear = clearance(root, MAIN_CAM_INV_VIEW_MATRIX[3].xyz);
	vec3 leaf = root + (VERTEX - root) * mix(1.0, mix(0.4, 1.0, smoothstep(0.4, 1.5, clear)), yields);
	float up = leaf.y - root.y;
	vec3 at = gusted(leaf, root, min(up, 2.5), stiffness, TIME);
	VERTEX = mix(at, parted(at, root, up), yields);
	outward = NORMAL;
}

void fragment() {
	vec4 leaf = texture(sprite, UV);
	ALBEDO = leaf.rgb * COLOR.rgb;
	ALPHA = leaf.a;
	ALPHA_SCISSOR_THRESHOLD = cut;
	NORMAL = normalize((VIEW_MATRIX * vec4(outward, 0.0)).xyz);
	ROUGHNESS = 1.0;
	SPECULAR = 0.1;
	BACKLIGHT = vec3(0.18, 0.16, 0.08);
}
