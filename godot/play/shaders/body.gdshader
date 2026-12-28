shader_type spatial;

uniform sampler2DArray fabrics : source_color, repeat_enable, filter_linear_mipmap_anisotropic;
uniform float worn_before = 0.0;
uniform float worn_now = 0.0;
uniform float sweep = 1.0;

varying vec3 bind_at;
varying vec3 bind_normal;

vec3 to_linear(vec3 colour) {
	return mix(pow((colour + 0.055) / 1.055, vec3(2.4)), colour / 12.92, lessThan(colour, vec3(0.04045)));
}

vec3 cloth(float fabric, vec3 weights) {
	vec3 at = bind_at * 1.75;
	return texture(fabrics, vec3(at.zy, fabric)).rgb * weights.x
		+ texture(fabrics, vec3(at.xz, fabric)).rgb * weights.y
		+ texture(fabrics, vec3(at.xy, fabric)).rgb * weights.z;
}

vec3 uniform_colour() {
	vec3 weights = pow(abs(normalize(bind_normal)), vec3(4.0));
	weights /= weights.x + weights.y + weights.z;
	float edge = bind_at.y / 1.85 + 0.05 * sin(bind_at.x * 40.0 + bind_at.z * 31.0) * sin(bind_at.y * 47.0);
	float changed = smoothstep(edge - 0.03, edge + 0.03, sweep * 1.3 - 0.12);
	float weave = 0.94 + 0.06 * sin(bind_at.y * 900.0) * sin((bind_at.x + bind_at.z) * 900.0);
	return mix(cloth(worn_before, weights), cloth(worn_now, weights), changed) * weave;
}

void vertex() {
	bind_at = CUSTOM0.xyz;
	bind_normal = CUSTOM1.xyz;
}

void fragment() {
	ALBEDO = to_linear(COLOR.rgb);
	if (COLOR.a > 0.35) {
		ALBEDO = mix(ALBEDO, uniform_colour(), smoothstep(0.35, 0.65, COLOR.a));
	}
	ROUGHNESS = UV.x;
}
