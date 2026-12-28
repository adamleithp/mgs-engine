shader_type spatial;

uniform sampler2DArray layers : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2DArray slopes : filter_linear_mipmap_anisotropic, repeat_enable;
uniform float layer = 0.0;
uniform vec3 tint : source_color = vec3(1.0);
uniform float size = 2.4;
uniform float roughness = 0.92;
uniform float metalness = 0.0;
uniform float bump = 1.2;
uniform float ridge_pitch = 0.0;

const float BROAD = 0.23;
const float RIDGE_LEAN = 0.6;

varying vec3 spot;
varying vec3 facing;
varying float along;

void vertex() {
	spot = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	facing = MODEL_NORMAL_MATRIX * NORMAL;
	along = abs(NORMAL.x) > abs(NORMAL.z) ? VERTEX.z : VERTEX.x;
}

vec4 wrap(vec3 w, vec3 p) {
	return texture(layers, vec3(p.zy, layer)) * w.x + texture(layers, vec3(p.xz, layer)) * w.y + texture(layers, vec3(p.xy, layer)) * w.z;
}

vec3 wrap_slope(vec3 w, vec3 p) {
	vec2 a = texture(slopes, vec3(p.zy, layer)).rg - 0.5;
	vec2 b = texture(slopes, vec3(p.xz, layer)).rg - 0.5;
	vec2 c = texture(slopes, vec3(p.xy, layer)).rg - 0.5;
	return vec3(0.0, a.y, a.x) * w.x + vec3(b.x, 0.0, b.y) * w.y + vec3(c.x, c.y, 0.0) * w.z;
}

void fragment() {
	vec3 outward = normalize(facing);
	vec3 w = pow(abs(outward), vec3(5.0));
	w /= w.x + w.y + w.z;
	vec3 p = spot / size;
	ALBEDO = tint * wrap(w, p).rgb * mix(0.72, 1.28, wrap(w, p * BROAD).a);
	vec3 lean = -wrap_slope(w, p) * bump;
	if (ridge_pitch > 0.0) {
		float wave = along / ridge_pitch * TAU;
		float seen = smoothstep(0.5, 0.12, fwidth(along) / ridge_pitch) * (1.0 - w.y);
		lean += cross(outward, vec3(0.0, 1.0, 0.0)) * cos(wave) * RIDGE_LEAN * seen;
		ALBEDO *= 1.0 - 0.18 * seen * (0.5 - 0.5 * sin(wave));
	}
	NORMAL = normalize((VIEW_MATRIX * vec4(outward + lean, 0.0)).xyz) * (FRONT_FACING ? 1.0 : -1.0);
	ROUGHNESS = roughness;
	METALLIC = metalness;
}
