shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, depth_test_disabled, cull_disabled, fog_disabled, shadows_disabled, skip_vertex_transform;

const int GUARDS = 32;
const float WAVES = 3.0;

uniform float clock;
uniform float shown;
uniform vec4 calm : source_color;
uniform vec4 stirs[GUARDS];
uniform vec4 tones[GUARDS] : source_color;

varying float across_strand;
varying vec4 ink;

void vertex() {
	float wave = UV.x;
	float swell = 0.0;
	float urgency = 0.0;
	float weight = 0.03;
	vec3 tone = calm.rgb * weight;
	for (int i = 0; i < GUARDS; i++) {
		float lobe = exp(7.0 * (dot(VERTEX.xz, stirs[i].xy) - 1.0));
		float felt = lobe * stirs[i].z;
		swell += felt * felt;
		urgency = max(urgency, lobe * stirs[i].w);
		float say = felt * (1.0 + 6.0 * stirs[i].w);
		tone += tones[i].rgb * say;
		weight += say;
	}
	swell = sqrt(swell);
	float angle = atan(VERTEX.x, VERTEX.z);
	float travel = fract(clock * 6.0 + wave / WAVES);
	float is_wave = step(0.5, wave);
	float uneven = 0.02 * sin(angle * 3.0 + clock * TAU) + 0.015 * sin(angle * 5.0 - clock * TAU * 2.0);
	float ripple = 0.05 * urgency * sin(angle * 14.0 - clock * TAU * 9.0);
	float rise = swell + ripple + is_wave * travel * urgency * 0.75;
	float strength = mix(0.34 + 0.6 * smoothstep(0.0, 0.3, swell), urgency * sin(travel * PI), is_wave);

	vec3 at = (MODELVIEW_MATRIX * vec4(VERTEX * (1.1 + uneven + rise) + vec3(0.0, rise * 0.45, 0.0), 1.0)).xyz;
	vec3 along = mat3(MODELVIEW_MATRIX) * vec3(VERTEX.z, 0.0, -VERTEX.x);
	vec3 across = normalize(cross(along, at));
	at -= across * UV.y * at.z * mix(0.005, 0.011, smoothstep(0.0, 0.4, swell)) * step(0.01, strength);
	VERTEX = at;
	across_strand = UV.y;
	ink = vec4(tone / weight, strength);
}

void fragment() {
	float edge = abs(across_strand);
	float core = smoothstep(0.75, 0.3, edge);
	ALBEDO = ink.rgb * core;
	ALPHA = ink.a * shown * mix(0.45 * (1.0 - edge), 1.0, core);
}
