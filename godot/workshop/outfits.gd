class_name Outfits


static func scout() -> Array[Lump]:
	var cloth := Lump.Cloth.new("6a6a50", true)
	var lumps := _tailored_body(cloth)
	lumps.append(Lump.ball(Vector3(0.0, 1.66, -0.012), Vector3(0.108, 0.126, 0.122)).in_cloth(cloth, 0.02, Rig.Bone.HEAD))
	lumps.append(Lump.ball(Vector3(0.0, 1.62, -0.075), Vector3(0.085, 0.1, 0.085)).in_cloth(cloth, 0.03, Rig.Bone.HEAD))
	lumps.append(Lump.cone(Vector3(0.0, 1.54, -0.03), Vector3(0.0, 1.45, -0.03), 0.082, 0.122).in_cloth(cloth, 0.03))
	lumps.append(Lump.ball(Vector3(0.0, 1.662, 0.115), Vector3(0.074, 0.094, 0.1)).in_colour("000000").cutting())
	lumps.append(_face("8a5f45"))
	lumps.append(Lump.ball(Vector3(0.0, 1.598, 0.042), Vector3(0.078, 0.052, 0.074)).in_colour("5f3b2b", 0.006, Rig.Bone.HEAD))
	lumps.append(Lump.ball(Vector3(0.0, 1.492, 0.012), Vector3(0.122, 0.048, 0.112)).in_colour("5f3b2b", 0.012))
	lumps.append(Lump.cone(Vector3(0.05, 1.47, -0.1), Vector3(0.075, 1.3, -0.25), 0.03, 0.022).in_colour("5f3b2b", 0.01, Rig.Bone.CHEST))
	lumps.append(Lump.box(Vector3(0.0, 1.27, -0.172), Vector3(0.125, 0.155, 0.062), 0.035).in_colour("3d3a2c", 0.006, Rig.Bone.CHEST))
	lumps.append(Lump.box(Vector3(0.0, 1.2, -0.235), Vector3(0.085, 0.07, 0.025), 0.018).in_colour("4b4735", 0.004, Rig.Bone.CHEST))
	lumps.append(Lump.cone(Vector3(-0.135, 1.452, -0.165), Vector3(0.135, 1.452, -0.165), 0.048, 0.048).in_colour("6b6247", 0.004, Rig.Bone.CHEST))
	lumps.append_array(Lump.cone(Vector3(0.095, 1.475, 0.045), Vector3(0.112, 1.2, 0.1), 0.017, 0.015).in_colour("2f2c22", 0.004).both_sides())
	lumps.append(Lump.cone(Vector3(-0.095, 1.31, 0.112), Vector3(0.095, 1.31, 0.112), 0.012, 0.012).in_colour("2f2c22", 0.004))
	lumps.append(Lump.ball(Vector3(0.0, 1.03, -0.004), Vector3(0.156, 0.027, 0.121)).in_colour("2f2c22", 0.004))
	lumps.append_array(Lump.box(Vector3(0.152, 0.985, 0.03), Vector3(0.027, 0.05, 0.045), 0.015).in_colour("46412f", 0.004, Rig.Bone.HIPS).both_sides())
	lumps.append(Lump.box(Vector3(0.06, 1.005, 0.118), Vector3(0.036, 0.036, 0.02), 0.012).in_colour("46412f", 0.004, Rig.Bone.HIPS))
	lumps.append_array(Lump.ball(Vector3(0.106, 0.5, 0.062), Vector3(0.05, 0.066, 0.03)).in_colour("35322a", 0.006).both_sides())
	lumps.append_array(_gloves_and_boots("35302a", "2b261f"))
	return lumps


static func guard() -> Array[Lump]:
	var lumps := _tailored_body(Lump.Cloth.new("3f4a52", false))
	lumps.append(Lump.cone(Vector3(0.0, 1.55, -0.012), Vector3(0.0, 1.46, -0.015), 0.056, 0.07).in_colour("262b30", 0.02))
	lumps.append(Lump.ball(Vector3(0.0, 1.655, -0.006), Vector3(0.088, 0.115, 0.1)).in_colour("262b30", 0.006, Rig.Bone.HEAD))
	lumps.append(_face("a47a5e"))
	lumps.append(Lump.ball(Vector3(0.0, 1.6, 0.045), Vector3(0.074, 0.05, 0.07)).in_colour("262b30", 0.006, Rig.Bone.HEAD))
	lumps.append(Lump.ball(Vector3(0.0, 1.715, -0.008), Vector3(0.123, 0.098, 0.135)).in_colour("59646b", 0.003, Rig.Bone.HEAD))
	lumps.append(Lump.cone(Vector3(-0.06, 1.71, 0.112), Vector3(0.06, 1.71, 0.112), 0.018, 0.018).in_colour("23282c", 0.003, Rig.Bone.HEAD))
	lumps.append(Lump.box(Vector3(0.0, 1.27, -0.004), Vector3(0.162, 0.165, 0.138), 0.06).in_colour("2e353a", 0.004, Rig.Bone.CHEST))
	lumps.append_array(Lump.box(Vector3(0.062, 1.17, 0.14), Vector3(0.045, 0.05, 0.024), 0.012).in_colour("394147", 0.004, Rig.Bone.CHEST).both_sides())
	lumps.append_array(Lump.cone(Vector3(0.235, 1.365, -0.01), Vector3(0.262, 1.332, -0.011), 0.066, 0.064).in_colour("d9b26a", 0.002, Rig.Bone.UPPER_ARM_L).both_sides())
	lumps.append(Lump.ball(Vector3(0.0, 1.02, -0.004), Vector3(0.16, 0.028, 0.125)).in_colour("1d2023", 0.004))
	lumps.append(Lump.box(Vector3(0.16, 0.95, 0.0), Vector3(0.03, 0.08, 0.035), 0.014).in_colour("1d2023", 0.004, Rig.Bone.HIPS))
	lumps.append(Lump.cone(Vector3(-0.165, 1.0, -0.03), Vector3(-0.18, 0.76, -0.05), 0.017, 0.017).in_colour("15181a", 0.003, Rig.Bone.HIPS))
	lumps.append_array(Lump.ball(Vector3(0.106, 0.5, 0.062), Vector3(0.05, 0.066, 0.03)).in_colour("23282c", 0.006).both_sides())
	lumps.append_array(_gloves_and_boots("1f2326", "1b1d1f"))
	return lumps


static func _tailored_body(cloth: Lump.Cloth) -> Array[Lump]:
	var lumps: Array[Lump] = []
	lumps.append(Lump.ball(Vector3(0.0, 0.96, -0.012), Vector3(0.158, 0.12, 0.122)).in_cloth(cloth))
	lumps.append(Lump.ball(Vector3(0.0, 1.11, 0.0), Vector3(0.142, 0.17, 0.106)).in_cloth(cloth))
	lumps.append(Lump.ball(Vector3(0.0, 1.31, -0.008), Vector3(0.172, 0.17, 0.118)).in_cloth(cloth))
	lumps.append_array(Lump.cone(Vector3(0.08, 1.43, -0.012), Vector3(0.178, 1.425, -0.012), 0.066, 0.066).in_cloth(cloth).both_sides())
	lumps.append_array(Lump.cone(Rig.SHOULDER, Rig.ELBOW, 0.064, 0.05).in_cloth(cloth).both_sides())
	lumps.append_array(Lump.cone(Rig.ELBOW, Rig.WRIST, 0.052, 0.036).in_cloth(cloth).both_sides())
	lumps.append_array(Lump.cone(Rig.HIP, Rig.KNEE, 0.092, 0.066).in_cloth(cloth).both_sides())
	lumps.append_array(Lump.cone(Rig.KNEE, Vector3(0.109, 0.2, -0.01), 0.066, 0.058).in_cloth(cloth).both_sides())
	return lumps


static func _gloves_and_boots(glove: String, boot: String) -> Array[Lump]:
	var lumps: Array[Lump] = []
	lumps.append_array(Lump.cone(Vector3(0.51, 1.037, 0.0), Vector3(0.548, 0.99, 0.002), 0.041, 0.04).in_colour(glove, 0.008, Rig.Bone.HAND_L).both_sides())
	lumps.append_array(Lump.cone(Vector3(0.55, 0.989, 0.002), Vector3(0.596, 0.932, 0.006), 0.04, 0.027).in_colour(glove, 0.02, Rig.Bone.HAND_L).both_sides())
	lumps.append_array(Lump.cone(Vector3(0.548, 0.985, 0.025), Vector3(0.556, 0.948, 0.05), 0.02, 0.014).in_colour(glove, 0.015, Rig.Bone.HAND_L).both_sides())
	lumps.append_array(Lump.cone(Vector3(0.109, 0.25, -0.012), Vector3(0.11, 0.1, -0.015), 0.061, 0.053).in_colour(boot, 0.006).both_sides())
	lumps.append_array(Lump.cone(Vector3(0.11, 0.052, -0.04), Vector3(0.12, 0.044, 0.125), 0.052, 0.046).in_colour(boot, 0.03, Rig.Bone.FOOT_L).both_sides())
	return lumps


static func _face(skin: String) -> Lump:
	return Lump.ball(Vector3(0.0, 1.652, 0.022), Vector3(0.08, 0.112, 0.088)).in_colour(skin, 0.004, Rig.Bone.HEAD)
