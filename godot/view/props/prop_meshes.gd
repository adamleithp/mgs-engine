class_name PropMeshes

const VARIANTS := 4

static var _builders: Dictionary[String, Callable] = {
	awning = StationProps.awning,
	bale = FarmProps.bale,
	barrel = StationProps.barrel,
	barrier = StationProps.barrier,
	bridge = FarmProps.bridge,
	bunker = StationProps.bunker,
	cart = FarmProps.cart,
	container = StationProps.container,
	crate = StationProps.crate,
	drain = NatureProps.drain,
	fieldwall = FarmProps.field_wall,
	generator = StationProps.generator,
	hollowlog = NatureProps.hollow_log,
	hut = StationProps.hut,
	lamppost = StationProps.lamppost,
	log = NatureProps.log,
	mastleg = StationProps.block,
	pallets = FarmProps.pallets,
	platform = StationProps.platform,
	post = StationProps.block,
	reel = FarmProps.reel,
	rock = NatureProps.rock,
	sandbags = FarmProps.sandbags,
	snag = NatureProps.snag,
	step = StationProps.block,
	stump = NatureProps.stump,
	terminal = StationProps.terminal,
	timber = FarmProps.log_wall,
	truck = StationProps.truck,
	wall = StationProps.wall,
	wattle = FarmProps.wattle,
	well = NatureProps.well,
	woodpile = FarmProps.woodpile,
}
static var _made: Dictionary[String, ArrayMesh] = {}


static func of(prop: Prop) -> ArrayMesh:
	var variant := prop.id.hash() % VARIANTS
	var key := "%s %s %d %d" % [prop.look, prop.size, variant, prop.seed_value]
	if not _made.has(key):
		var kit := PropKit.new(prop, variant)
		_builders[prop.look].call(kit)
		_made[key] = kit.finish()
	return _made[key]
