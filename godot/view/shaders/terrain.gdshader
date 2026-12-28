shader_type spatial;

uniform sampler2DArray layers : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2DArray slopes : filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D soft_cover : filter_linear;
uniform sampler2D hard_cover : filter_linear;
uniform float half_size;

const float SIZES[6] = float[](0.36, 0.42, 0.3, 0.85, 0.22, 0.3);
const vec3 TALL_GRASS = vec3(0.42, 0.35, 0.17);

varying vec3 spot;
varying float upright;

void vertex() {
	spot = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	upright = NORMAL.y;
}

vec4 ground(float layer, float scale) {
	vec2 p = spot.xz * scale;
	vec4 a = texture(layers, vec3(p, layer));
	vec4 b = texture(layers, vec3(mat2(vec2(0.8, -0.6), vec2(0.6, 0.8)) * p * 0.27 + 0.37, layer));
	return vec4(a.rgb * (0.62 + 0.86 * b.a), a.a * 0.7 + b.a * 0.3);
}

void fragment() {
	vec2 uv = clamp((spot.xz + half_size) / (2.0 * half_size), 0.001, 0.999);
	vec4 soft = texture(soft_cover, uv);
	vec4 hard = texture(hard_cover, uv);
	float outside = smoothstep(half_size - 11.0, half_size, max(abs(spot.x), abs(spot.z)));
	soft = mix(soft, vec4(0.35, 0.65, 0.0, 0.0), outside);
	hard = mix(hard, vec4(0.0), outside);
	float cliff = smoothstep(0.84, 0.66, upright);
	soft *= 1.0 - cliff;
	hard.x = max(hard.x, cliff);
	float w[6] = float[](soft.x, soft.y, soft.z, soft.w, hard.x, hard.y);
	vec2 tilt = vec2(0.0);
	vec4 sum = vec4(0.0);
	float total = 0.0;
	for (int i = 0; i < 6; i++) {
		if (w[i] < 0.01) {
			continue;
		}
		vec4 t = ground(float(i), SIZES[i]);
		float k = w[i] * (0.15 + t.a) * w[i];
		sum += t * k;
		tilt += (texture(slopes, vec3(spot.xz * SIZES[i], float(i))).rg - 0.5) * k;
		total += k;
	}
	sum /= max(total, 0.0001);
	tilt /= max(total, 0.0001);
	float broad = texture(layers, vec3(spot.xz * 0.021, 2.0)).a;
	float slab = 0.0;
	if (hard.y > 0.5) {
		vec2 joint = abs(fract(spot.xz / 3.6) - 0.5);
		slab = smoothstep(0.492, 0.497, max(joint.x, joint.y));
	}
	vec3 colour = sum.rgb * mix(0.72, 1.3, broad) * (1.0 - 0.45 * slab);
	colour = mix(colour, TALL_GRASS * (0.6 + 0.8 * sum.a), 0.6 * max(hard.z, hard.w));
	ALBEDO = colour * mix(vec3(1.0), vec3(0.8, 0.78, 0.76), soft.z);
	ROUGHNESS = mix(0.95, 0.5, soft.z * smoothstep(0.55, 0.3, sum.a));
	NORMAL = normalize(NORMAL - mat3(VIEW_MATRIX) * vec3(tilt.x, 0.0, tilt.y) * 1.6);
}
