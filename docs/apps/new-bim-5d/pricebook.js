/* New BIM 5D: the sample cost and duration base.
   One line per assembly: what it is, how it is measured on the model, an installed unit price for two sample regions,
   how that price splits into materials, labour and equipment, and how much one crew installs in a working day.
   Prices are per METRIC unit (m, m2, m3, kg, ea); the app converts them for display when the units are set to US.

   US  = United States national average, 2026, installed, including the trade contractor's overhead and profit.
         Built from typical published unit-cost ranges (cost books, contractor surveys); not a quote.
   CO  = Bogota, Colombia, 2026, costo directo (materiales, mano de obra, equipo) sin AIU.
         Built from public reference price lists updated with the construction cost index (ICOCED, DANE); not a quote.
   Output = units one crew of `crew` people installs per 8-hour day, used for durations (labour-hours per unit = crew*8/output).
   Every value is a starting point the user replaces with their own (Excel template). */

export const REGIONS = {
  US: { id: 'US', name: 'United States · national average 2026', currency: 'USD', units: 'imperial', daysPerWeek: 5, gc: 9, ohp: 10, contingency: 5,
        ohpLabel: 'Contractor overhead and profit', basis: 'Typical installed unit costs, US national average 2026, incl. trade contractor O&P. Sample values, not a quote.' },
  CO: { id: 'CO', name: 'Colombia · Bogotá 2026', currency: 'COP', units: 'metric', daysPerWeek: 6, gc: 7, ohp: 22, contingency: 3,
        ohpLabel: 'AIU (administración, imprevistos, utilidad)', basis: 'Costo directo típico Bogotá 2026 (materiales, mano de obra y equipo), sin AIU. Valores de muestra, no una cotización.' },
};

/* chapters = the budget's main headings and the trades of the schedule, in building order */
export const CHAPTERS = [
  { id: 'GEN', no: 0, name: 'Site preparation', crews: 1 },
  { id: 'SUB', no: 1, name: 'Earthwork and foundations', crews: 2 },
  { id: 'STR', no: 2, name: 'Structure', crews: 2 },
  { id: 'WAL', no: 3, name: 'Walls and partitions', crews: 3 },
  { id: 'ENV', no: 4, name: 'Envelope and roofing', crews: 2 },
  { id: 'MEP', no: 5, name: 'Mechanical, electrical, plumbing and lifts', crews: 3 },
  { id: 'FIN', no: 6, name: 'Finishes, casework and furnishings', crews: 4 },
  { id: 'DOR', no: 7, name: 'Doors', crews: 1 },
  { id: 'SIT', no: 8, name: 'Sitework and landscaping', crews: 1 },
];

/* measure: how the quantity comes from the element
   count = number of elements · len = length along the element (m) · top = top-face area (floors, roofs, ceilings)
   side = one face of a vertical element (walls, panels) · any = the larger of top and side · vol = solid volume (m3)
   steel = mass of steel (kg) from the volume, or from the section name (W18x55, 16K6) · opening = width x height of a door or window
   surf = duct surface (length x perimeter) · gfa / foot / exc = derived from the building (gross floor area, footprint, excavation) */
const A = (code, ch, name, unit, measure, us, co, split, out, crew, extra) => ({ code, ch, name, unit, measure, us, co, mat: split[0], lab: split[1], eq: split[2], out, crew, ...(extra || {}) });

export const CATALOG = [
  // site preparation and earthwork (derived from the model's footprint and depth)
  A('GEN.PRE', 'GEN', 'Site preparation, fencing and temporary works', 'm2', 'foot', 26, 38000, [.45, .45, .10], 450, 4, { derived: true }),
  A('SUB.EXC', 'SUB', 'Bulk excavation and haul-off (basement)', 'm3', 'exc', 38, 62000, [.10, .30, .60], 260, 3, { derived: true }),
  A('SUB.FDN', 'SUB', 'Foundations allowance (no footings in the model)', 'm2', 'foot', 145, 420000, [.55, .35, .10], 45, 6, { derived: true, allowance: true }),
  A('SUB.FTG', 'SUB', 'Concrete footings and pile caps, formwork and rebar', 'm3', 'vol', 620, 1150000, [.55, .35, .10], 20, 6),
  A('SUB.PIL', 'SUB', 'Drilled piers and piles', 'm3', 'vol', 780, 1300000, [.45, .30, .25], 16, 5),
  // structure
  A('STR.COL', 'STR', 'Concrete columns: formwork, rebar and concrete', 'm3', 'vol', 2050, 1950000, [.40, .50, .10], 6, 8),
  A('STR.SLB', 'STR', 'Concrete slabs: formwork, rebar, concrete and finish', 'm3', 'vol', 980, 1450000, [.48, .42, .10], 18, 10),
  A('STR.BM',  'STR', 'Concrete beams: formwork, rebar and concrete', 'm3', 'vol', 1650, 1750000, [.42, .48, .10], 7, 8),
  A('STR.WAL', 'STR', 'Concrete walls (cores, shear and foundation walls)', 'm3', 'vol', 1250, 1650000, [.45, .45, .10], 9, 8),
  A('STR.DCK', 'STR', 'Composite slab on metal deck: deck, mesh and concrete', 'm2', 'top', 140, 215000, [.60, .32, .08], 120, 8),
  A('STR.RDK', 'STR', 'Metal roof deck', 'm2', 'top', 55, 95000, [.65, .30, .05], 250, 5),
  A('STR.STL', 'STR', 'Structural steel: beams, columns and bracing, erected', 'kg', 'steel', 5.4, 13500, [.55, .35, .10], 4000, 6),
  A('STR.JST', 'STR', 'Open-web steel joists, erected', 'kg', 'steel', 4.6, 12000, [.60, .32, .08], 5000, 6),
  A('STR.STC', 'STR', 'Concrete stair flight with landing', 'ea', 'count', 9500, 8500000, [.40, .52, .08], .5, 6),
  A('STR.STS', 'STR', 'Steel stair flight with landing and handrails', 'ea', 'count', 14000, 12000000, [.60, .35, .05], .5, 4),
  A('STR.RMP', 'STR', 'Concrete ramp', 'm3', 'vol', 1100, 1500000, [.48, .42, .10], 12, 8),
  // walls and partitions
  A('WAL.GWB', 'WAL', 'Metal stud and gypsum board partition, finished both faces', 'm2', 'side', 118, 115000, [.42, .58, 0], 35, 4),
  A('WAL.GWR', 'WAL', 'Fire-rated partition (1 to 2 hours), finished both faces', 'm2', 'side', 150, 150000, [.45, .55, 0], 28, 4),
  A('WAL.FUR', 'WAL', 'Furring, chase or beam-wrap wall, one face', 'm2', 'side', 78, 70000, [.40, .60, 0], 40, 3),
  A('WAL.CMU', 'WAL', 'Masonry wall (block or brick), plastered and painted both faces', 'm2', 'side', 185, 135000, [.45, .55, 0], 12, 3),
  A('WAL.GLS', 'WAL', 'Interior glazed partition', 'm2', 'side', 650, 520000, [.70, .30, 0], 10, 3),
  A('WAL.STP', 'WAL', 'Steel plate wall (planters, guards)', 'kg', 'steel', 7.5, 16000, [.55, .40, .05], 600, 3),
  // envelope and roofing
  A('ENV.RSC', 'ENV', 'Exterior wall: rainscreen cladding on metal stud, insulated', 'm2', 'side', 590, 450000, [.58, .38, .04], 15, 4),
  A('ENV.BRK', 'ENV', 'Exterior wall: brick veneer on back-up wall', 'm2', 'side', 340, 185000, [.45, .55, 0], 10, 3),
  A('ENV.EIF', 'ENV', 'Exterior wall: EIFS or stucco on back-up wall', 'm2', 'side', 230, 150000, [.45, .55, 0], 20, 3),
  A('ENV.CWG', 'ENV', 'Curtain wall vision glass', 'm2', 'any', 650, 420000, [.68, .30, .02], 25, 4),
  A('ENV.CWS', 'ENV', 'Curtain wall spandrel or solid panel', 'm2', 'any', 420, 300000, [.65, .33, .02], 25, 4),
  A('ENV.MUL', 'ENV', 'Curtain wall mullions and framing', 'm', 'len', 150, 95000, [.65, .33, .02], 60, 4),
  A('ENV.WIN', 'ENV', 'Windows: aluminium frame, glazed, installed', 'm2', 'opening', 900, 450000, [.72, .28, 0], 8, 2),
  A('ENV.ROF', 'ENV', 'Roofing: membrane on rigid insulation', 'm2', 'top', 155, 110000, [.60, .37, .03], 120, 5),
  A('ENV.GRF', 'ENV', 'Green roof: drainage layer, growing media and planting', 'm2', 'top', 320, 280000, [.60, .40, 0], 60, 4),
  A('ENV.PAV', 'ENV', 'Roof terrace pavers and decking', 'm2', 'top', 260, 190000, [.60, .40, 0], 40, 3),
  A('ENV.SOF', 'ENV', 'Exterior soffit', 'm2', 'any', 160, 120000, [.50, .50, 0], 25, 3),
  A('ENV.DSP', 'ENV', 'Downspouts, scuppers and roof accessories', 'ea', 'count', 450, 250000, [.60, .40, 0], 8, 2),
  A('ENV.PV',  'ENV', 'Solar photovoltaic panels, mounted and connected', 'ea', 'count', 1100, 2200000, [.75, .25, 0], 20, 3),
  // doors
  A('DOR.WD',  'DOR', 'Interior door: wood leaf, frame and hardware', 'ea', 'count', 1450, 850000, [.70, .30, 0], 5, 2),
  A('DOR.WD2', 'DOR', 'Double door: two leaves, frame and hardware', 'ea', 'count', 2700, 1600000, [.70, .30, 0], 3, 2),
  A('DOR.HM',  'DOR', 'Hollow-metal or fire door, frame and hardware', 'ea', 'count', 2300, 1400000, [.70, .30, 0], 4, 2),
  A('DOR.AL',  'DOR', 'Aluminium and glass entrance door', 'ea', 'count', 6500, 3500000, [.75, .25, 0], 1, 3),
  A('DOR.SL',  'DOR', 'Sliding or patio door', 'ea', 'count', 3200, 2200000, [.75, .25, 0], 2, 2),
  A('DOR.OH',  'DOR', 'Overhead or rolling door', 'ea', 'count', 6000, 6500000, [.75, .25, 0], 1, 3),
  // mechanical, electrical, plumbing and lifts
  A('MEP.WC',  'MEP', 'Water closet, set and connected', 'ea', 'count', 1050, 620000, [.55, .45, 0], 3, 2),
  A('MEP.LAV', 'MEP', 'Lavatory with faucet, set and connected', 'ea', 'count', 850, 420000, [.55, .45, 0], 3, 2),
  A('MEP.SNK', 'MEP', 'Kitchen or service sink with faucet, set and connected', 'ea', 'count', 950, 480000, [.55, .45, 0], 3, 2),
  A('MEP.SHW', 'MEP', 'Shower with valve and drain', 'ea', 'count', 1800, 750000, [.55, .45, 0], 2, 2),
  A('MEP.TUB', 'MEP', 'Bathtub with valve and drain', 'ea', 'count', 2100, 1050000, [.60, .40, 0], 1.5, 2),
  A('MEP.URN', 'MEP', 'Urinal with flush valve, set and connected', 'ea', 'count', 950, 550000, [.55, .45, 0], 3, 2),
  A('MEP.FD',  'MEP', 'Floor drain', 'ea', 'count', 650, 120000, [.50, .50, 0], 6, 2),
  A('MEP.RD',  'MEP', 'Roof drain', 'ea', 'count', 1150, 280000, [.55, .45, 0], 4, 2),
  A('MEP.RIN', 'MEP', 'Plumbing rough-in at a fixture (supply, waste and vent)', 'ea', 'count', 650, 280000, [.40, .60, 0], 4, 2),
  A('MEP.WSH', 'MEP', 'Washing machine box and connection', 'ea', 'count', 450, 180000, [.50, .50, 0], 6, 2),
  A('MEP.FIX', 'MEP', 'Other plumbing fixture or connection', 'ea', 'count', 950, 500000, [.55, .45, 0], 3, 2),
  A('MEP.PCU', 'MEP', 'Copper pipe with hangers', 'm', 'len', [12, 3.7], [12000, 2600], [.55, .45, 0], 25, 2, { byDia: true }),
  A('MEP.PPV', 'MEP', 'PVC or plastic pipe with hangers', 'm', 'len', [18, .85], [9000, 430], [.45, .55, 0], 30, 2, { byDia: true }),
  A('MEP.PCI', 'MEP', 'Cast-iron pipe with hangers', 'm', 'len', [40, 1.35], [30000, 1500], [.55, .45, 0], 18, 2, { byDia: true }),
  A('MEP.PST', 'MEP', 'Steel pipe with hangers', 'm', 'len', [30, 1.6], [25000, 1300], [.50, .45, .05], 15, 2, { byDia: true }),
  A('MEP.PFT', 'MEP', 'Pipe fittings', 'ea', 'count', [22, 1.4], [9000, 380], [.45, .55, 0], 20, 2, { byDia: true }),
  A('MEP.VLV', 'MEP', 'Valves', 'ea', 'count', 280, 150000, [.65, .35, 0], 10, 2),
  A('MEP.DCT', 'MEP', 'Galvanized ductwork with hangers and insulation', 'm2', 'surf', 95, 120000, [.50, .50, 0], 25, 3),
  A('MEP.DFT', 'MEP', 'Duct fittings', 'ea', 'count', 220, 160000, [.50, .50, 0], 12, 3),
  A('MEP.AIR', 'MEP', 'Air terminals: diffusers and grilles', 'ea', 'count', 260, 180000, [.60, .40, 0], 15, 2),
  A('MEP.EQ',  'MEP', 'Mechanical equipment: pumps, tanks, fans and units', 'ea', 'count', 6500, 9000000, [.75, .20, .05], 1, 3),
  A('MEP.LGT', 'MEP', 'Light fixture with branch circuit', 'ea', 'count', 480, 320000, [.55, .45, 0], 12, 2),
  A('MEP.ELE', 'MEP', 'Electrical devices and equipment', 'ea', 'count', 650, 380000, [.55, .45, 0], 8, 2),
  A('MEP.CBL', 'MEP', 'Cable tray and conduit runs', 'm', 'len', 90, 85000, [.55, .45, 0], 30, 2),
  A('MEP.ELV', 'MEP', 'Elevator, installed', 'ea', 'count', 185000, 380000000, [.80, .20, 0], .022, 3),
  A('MEP.ESC', 'MEP', 'Escalator, installed', 'ea', 'count', 450000, 900000000, [.80, .20, 0], .015, 4),
  A('MEP.AHV', 'MEP', 'HVAC systems allowance (not in the model)', 'm2', 'gfa', 300, 45000, [.55, .45, 0], 60, 4, { derived: true, allowance: true }),
  A('MEP.AEL', 'MEP', 'Electrical distribution allowance (not in the model)', 'm2', 'gfa', 250, 120000, [.50, .50, 0], 80, 4, { derived: true, allowance: true }),
  A('MEP.APL', 'MEP', 'Plumbing piping allowance (not in the model)', 'm2', 'gfa', 120, 85000, [.50, .50, 0], 80, 4, { derived: true, allowance: true }),
  A('MEP.AFP', 'MEP', 'Fire protection allowance (not in the model)', 'm2', 'gfa', 45, 38000, [.50, .50, 0], 150, 4, { derived: true, allowance: true }),
  // finishes, casework and furnishings
  A('FIN.LAM', 'FIN', 'Laminate flooring', 'm2', 'top', 72, 95000, [.60, .40, 0], 60, 2),
  A('FIN.LVT', 'FIN', 'Vinyl or resilient flooring', 'm2', 'top', 80, 85000, [.60, .40, 0], 60, 2),
  A('FIN.CPT', 'FIN', 'Carpet', 'm2', 'top', 60, 75000, [.65, .35, 0], 90, 2),
  A('FIN.TIL', 'FIN', 'Ceramic or porcelain tile floor', 'm2', 'top', 190, 140000, [.50, .50, 0], 15, 2),
  A('FIN.WOD', 'FIN', 'Wood flooring', 'm2', 'top', 150, 220000, [.65, .35, 0], 30, 2),
  A('FIN.PCN', 'FIN', 'Polished or sealed concrete floor', 'm2', 'top', 55, 45000, [.30, .50, .20], 120, 3),
  A('FIN.FLR', 'FIN', 'Floor finish (type not recognised)', 'm2', 'top', 90, 90000, [.60, .40, 0], 40, 2),
  A('FIN.CGB', 'FIN', 'Gypsum board ceiling on metal framing, painted', 'm2', 'top', 98, 78000, [.40, .60, 0], 30, 3),
  A('FIN.ACT', 'FIN', 'Acoustic tile ceiling on grid', 'm2', 'top', 62, 62000, [.55, .45, 0], 60, 2),
  A('FIN.WTL', 'FIN', 'Wall tile', 'm2', 'any', 165, 120000, [.50, .50, 0], 12, 2),
  A('FIN.TRM', 'FIN', 'Base, crown and trim', 'm', 'len', 22, 24000, [.50, .50, 0], 60, 1),
  A('FIN.RLS', 'FIN', 'Steel railing', 'm', 'len', 395, 380000, [.60, .40, 0], 10, 2),
  A('FIN.RLG', 'FIN', 'Glass railing', 'm', 'len', 780, 750000, [.70, .30, 0], 6, 2),
  A('FIN.CAB', 'FIN', 'Cabinets and vanities', 'ea', 'count', 850, 750000, [.75, .25, 0], 8, 2),
  A('FIN.CTR', 'FIN', 'Countertops', 'm', 'len', 450, 650000, [.75, .25, 0], 12, 2),
  A('FIN.SHL', 'FIN', 'Shelving and closet fittings', 'ea', 'count', 320, 380000, [.70, .30, 0], 12, 2),
  A('FIN.KIT', 'FIN', 'Kitchenette unit', 'ea', 'count', 4500, 4200000, [.80, .20, 0], 2, 2),
  A('FIN.APP', 'FIN', 'Appliances', 'ea', 'count', 1400, 2400000, [.90, .10, 0], 10, 2),
  A('FIN.CHR', 'FIN', 'Chairs (FF&E, often supplied by the owner)', 'ea', 'count', 260, 260000, [1, 0, 0], 60, 1, { ffe: true }),
  A('FIN.TBL', 'FIN', 'Tables (FF&E, often supplied by the owner)', 'ea', 'count', 950, 900000, [.95, .05, 0], 20, 2, { ffe: true }),
  A('FIN.FUR', 'FIN', 'Other furniture (FF&E, often supplied by the owner)', 'ea', 'count', 650, 650000, [.95, .05, 0], 20, 2, { ffe: true }),
  A('FIN.SPC', 'FIN', 'Specialties: accessories, mirrors, signage', 'ea', 'count', 180, 120000, [.70, .30, 0], 20, 1),
  A('FIN.DCO', 'FIN', 'Decorative column or feature', 'ea', 'count', 2500, 2500000, [.70, .30, 0], 1, 2),
  // sitework
  A('SIT.PAV', 'SIT', 'Paving and sidewalks', 'm2', 'top', 130, 95000, [.55, .35, .10], 40, 4),
  A('SIT.TUR', 'SIT', 'Lawn and turf', 'm2', 'top', 16, 22000, [.60, .40, 0], 200, 2),
  A('SIT.SHR', 'SIT', 'Shrubs and plants', 'ea', 'count', 65, 45000, [.65, .35, 0], 40, 2),
  A('SIT.TRE', 'SIT', 'Trees', 'ea', 'count', 750, 450000, [.70, .25, .05], 6, 2),
  A('SIT.MRK', 'SIT', 'Pavement markings and striping', 'm', 'len', 4, 6000, [.40, .50, .10], 400, 2),
  A('SIT.FUR', 'SIT', 'Site furnishings: benches, racks, bollards', 'ea', 'count', 1200, 1100000, [.80, .20, 0], 4, 2),
  // not priced on their own
  A('X.INC', '', 'Included in another item', 'ea', 'count', 0, 0, [0, 0, 0], 0, 0, { skip: 'included' }),
  A('X.EXC', '', 'Not a building element (rooms, openings, containers)', 'ea', 'count', 0, 0, [0, 0, 0], 0, 0, { skip: 'excluded' }),
  A('X.UNK', '', 'Not recognised: give it a price in the Mapping', 'ea', 'count', 0, 0, [0, 0, 0], 0, 0, { skip: 'review' }),
];
export const BY_CODE = Object.fromEntries(CATALOG.map((a) => [a.code, a]));

/* nominal pipe sizes (mm) used to group pipes and fittings by diameter */
export const DN = [15, 20, 25, 32, 40, 50, 65, 80, 100, 125, 150, 200, 250, 300, 400];

/* classification: first rule that matches wins. cls = IFC classes (null = any), re = words in the family, type, name or material (own: not the material) */
const R = (cls, re, code, own) => ({ cls: cls && cls.split(' '), re, code, own: !!own });   // own: match the family, type and name only, not the material
export const RULES = [
  R('IFCSPACE IFCOPENINGELEMENT IFCANNOTATION IFCGRID IFCSITE IFCBUILDING IFCBUILDINGSTOREY IFCVIRTUALELEMENT IFCZONE', null, 'X.EXC'),
  R('IFCCURTAINWALL IFCSTAIR IFCRAMP IFCELEMENTASSEMBLY', null, 'X.EXC'),
  R('IFCBUILDINGELEMENTPROXY IFCWINDOW', /muntin/, 'X.INC'),
  R('IFCBUILDINGELEMENTPROXY', /parking space|parking stall|model text|\btext\b|label|annotation|entourage|\brpc (person|people|car|vehicle)/, 'X.EXC', 1),
  R('IFCBUILDINGELEMENTPROXY', /stair nosing|landing plate|stringer|canopy rib|rib centerplane/, 'X.INC', 1),
  R('IFCBUILDINGELEMENTPROXY', /slab edge.*(channel|plate|angle|steel)/, 'WAL.STP', 1),
  R('IFCBUILDINGELEMENTPROXY', /slab edge|bleacher|curb\b/, 'STR.BM', 1),
  R('IFCBUILDINGELEMENTPROXY', /canopy|pergola|bandstand|gazebo/, 'FIN.DCO', 1),
  R(null, /opening|recess|void|hole|cutout|reference column|sc_reference/, 'X.EXC'),
  R('IFCSLAB IFCMEMBER IFCRAILING IFCPLATE', /assembled stair|stair landing|landing|stringer|stair\b|escalera/, 'X.INC'),
  R('IFCSTAIRFLIGHT', /steel|metal|spiral|grating|acero/, 'STR.STS'),
  R('IFCSTAIRFLIGHT', null, 'STR.STC'),
  R('IFCRAMPFLIGHT', null, 'STR.RMP'),
  R('IFCFOOTING', null, 'SUB.FTG'),
  R('IFCPILE', null, 'SUB.PIL'),
  R('IFCSLAB IFCCOLUMN IFCBUILDINGELEMENTPROXY', /pile.?cap|dado/, 'SUB.FTG'),   // pile caps first: their family names also start with SFD_
  R('IFCSLAB IFCCOLUMN IFCBUILDINGELEMENTPROXY', /sfd|drilled|pier|caisson|pile(?!.*cap)|pilote|shaft/, 'SUB.PIL'),
  R('IFCSLAB IFCBUILDINGELEMENTPROXY', /pile.?cap|footing|zapata|fndn|foundation|cimenta|dado/, 'SUB.FTG'),
  // walls
  R('IFCWALL IFCWALLSTANDARDCASE', /curtain|storefront/, 'ENV.CWG'),
  R('IFCWALL IFCWALLSTANDARDCASE', /steel plate|metal plate|plate \d/, 'WAL.STP'),
  R('IFCWALL IFCWALLSTANDARDCASE', /glass|glazed|vidrio/, 'WAL.GLS'),
  R('IFCWALL IFCWALLSTANDARDCASE', /rainscreen|cladding|metal panel|acm|fachada ventilada|terracotta/, 'ENV.RSC'),
  R('IFCWALL IFCWALLSTANDARDCASE', /brick|ladrillo|veneer|stone|piedra/, 'ENV.BRK'),
  R('IFCWALL IFCWALLSTANDARDCASE', /eifs|stucco|render|exterior|ext\.|fachada/, 'ENV.EIF'),
  R('IFCWALL IFCWALLSTANDARDCASE', /concrete|concreto|foundation|retaining|shear|core\b|core -|cast.in.place|\bcip\b|hormig/, 'STR.WAL'),
  R('IFCWALL IFCWALLSTANDARDCASE', /cmu|block|bloque|masonry|mamposter/, 'WAL.CMU'),
  R('IFCWALL IFCWALLSTANDARDCASE', /chase|furring|soffit|beam wrap|wrap|one side|liner|shaft/, 'WAL.FUR'),
  R('IFCWALL IFCWALLSTANDARDCASE', /hr\)|hour|rated|fire|party|cortafuego/, 'WAL.GWR'),
  R('IFCWALL IFCWALLSTANDARDCASE', null, 'WAL.GWB'),
  // floors, roofs, ceilings
  R('IFCSLAB IFCCOVERING', /laminate|laminado/, 'FIN.LAM'),
  R('IFCSLAB IFCCOVERING', /vinyl|lvt|resilient|vinilo|linoleum|rubber/, 'FIN.LVT'),
  R('IFCSLAB IFCCOVERING', /carpet|alfombra/, 'FIN.CPT'),
  R('IFCSLAB IFCCOVERING', /tile|porcelain(?!.*float)|ceramic|cer[aá]mic|porcelanato|baldosa/, 'FIN.TIL'),
  R('IFCSLAB IFCCOVERING', /wood floor|hardwood|parquet|madera/, 'FIN.WOD'),
  R('IFCSLAB IFCCOVERING', /polished concrete|sealed concrete|concreto pulido/, 'FIN.PCN'),
  R('IFCSLAB IFCCOVERING', /finish floor|floor finish|acabado de piso/, 'FIN.FLR'),
  R('IFCSLAB IFCROOF IFCCOVERING', /planting|green roof|sculpture bed|planter bed|cubierta verde|sedum/, 'ENV.GRF'),
  R('IFCSLAB IFCROOF IFCCOVERING', /turf|lawn|grass|c[eé]sped|grama/, 'SIT.TUR'),
  R('IFCSLAB IFCROOF', /metal roof deck|roof deck no concrete|no concrete/, 'STR.RDK'),
  R('IFCSLAB IFCROOF', /metal deck|steel deck|composite|steeldeck|colaborante/, 'STR.DCK'),
  R('IFCSLAB IFCROOF', /roof.*(deck|paver|porcelain|brick|float)|decking|paver/, 'ENV.PAV'),
  R('IFCSLAB', /sidewalk|paving|hardscape|and[eé]n|pavimento|plaza|driveway/, 'SIT.PAV'),
  R('IFCROOF', /concrete|concreto/, 'STR.SLB'),
  R('IFCROOF', null, 'ENV.ROF'),
  R('IFCSLAB', null, 'STR.SLB'),
  R('IFCCOVERING', /exterior soffit|soffit/, 'ENV.SOF'),
  R('IFCCOVERING', /act\b|acoustic|lay.?in|modular|tile ceiling|2x2|2x4/, 'FIN.ACT'),
  R('IFCCOVERING', /ceiling|gwb|gypsum|drywall|cielo|plaster/, 'FIN.CGB'),
  R('IFCCOVERING', /wall/, 'FIN.WTL'),
  R('IFCCOVERING', null, 'FIN.FLR'),
  // frame
  R('IFCCOLUMN', /corinthian|doric|ionic|decorative|ornament/, 'FIN.DCO'),
  R('IFCCOLUMN IFCBEAM IFCMEMBER', /\bk-series|joist|\d+k\d+|vigueta/, 'STR.JST'),
  R('IFCCOLUMN IFCBEAM IFCMEMBER', /\bw ?\d+ ?x|w shapes|hss|steel|acero|angle|channel|\bc\d+x|pipe column|post|ipe|hea|heb|upn|tube|tubular|pergola/, 'STR.STL'),
  R('IFCCOLUMN', null, 'STR.COL'),
  R('IFCBEAM', null, 'STR.BM'),
  R('IFCMEMBER', /mullion|transom|parteluz/, 'ENV.MUL'),
  R('IFCMEMBER', null, 'STR.STL'),
  R('IFCPLATE', /solar|pv|photovolta/, 'ENV.PV'),
  R('IFCPLATE', /threshold|edge|trim/, 'X.INC'),
  R('IFCPLATE', /glaz|glass|vision|vidrio/, 'ENV.CWG'),
  R('IFCPLATE', null, 'ENV.CWS'),
  R('IFCCURTAINWALL', null, 'X.EXC'),
  R('IFCWINDOW', /door|puerta/, 'DOR.SL'),
  R('IFCWINDOW', null, 'ENV.WIN'),
  R('IFCDOOR', /overhead|rolling|roll.up|garage|sectional|coiling|enrollable/, 'DOR.OH', 1),
  R('IFCDOOR', /storefront|entrance|alumin|glass|vidrio|automatic/, 'DOR.AL', 1),
  R('IFCDOOR', /sliding|slider|patio|corrediza/, 'DOR.SL', 1),
  R('IFCDOOR', /double|pair|\bdbl|2 leaf|doble/, 'DOR.WD2', 1),
  R('IFCDOOR', /hollow metal|\bhm\b|metal|steel|fire|acero|met[aá]lica|stair|\d+\s*min\b|\d\s*hr\b|rated|exterior/, 'DOR.HM', 1),
  R('IFCDOOR', null, 'DOR.WD'),
  R('IFCRAILING', /striping|marking|parking stripe|se[nñ]alizaci/, 'SIT.MRK'),
  R('IFCRAILING', /glass|vidrio/, 'FIN.RLG'),
  R('IFCRAILING', null, 'FIN.RLS'),
  // MEP
  R('IFCTRANSPORTELEMENT', /escalator|moving walk/, 'MEP.ESC'),
  R('IFCTRANSPORTELEMENT', null, 'MEP.ELV'),
  R('IFCSANITARYTERMINAL IFCFLOWTERMINAL IFCWASTETERMINAL', /connection|rough.?in|stub/, 'MEP.RIN'),
  R('IFCSANITARYTERMINAL IFCFLOWTERMINAL IFCWASTETERMINAL', /water ?closet|toilet|\bwc\b|inodoro|sanitario/, 'MEP.WC'),
  R('IFCSANITARYTERMINAL IFCFLOWTERMINAL', /urinal|orinal/, 'MEP.URN'),
  R('IFCSANITARYTERMINAL IFCFLOWTERMINAL', /lavatory|vanity|basin|lavamanos|wash ?hand/, 'MEP.LAV'),
  R('IFCSANITARYTERMINAL IFCFLOWTERMINAL', /sink|lavaplatos|lavadero|mop|service/, 'MEP.SNK'),
  R('IFCSANITARYTERMINAL IFCFLOWTERMINAL', /shower|ducha/, 'MEP.SHW'),
  R('IFCSANITARYTERMINAL IFCFLOWTERMINAL', /tub|bath|ba[nñ]era/, 'MEP.TUB'),
  R('IFCSANITARYTERMINAL IFCFLOWTERMINAL IFCWASTETERMINAL', /roof drain|tragante/, 'MEP.RD'),
  R('IFCSANITARYTERMINAL IFCFLOWTERMINAL IFCWASTETERMINAL', /floor drain|drain|sif[oó]n|rejilla/, 'MEP.FD'),
  R('IFCSANITARYTERMINAL IFCFLOWTERMINAL', /washer|laundry|lavadora/, 'MEP.WSH'),
  R('IFCSANITARYTERMINAL IFCWASTETERMINAL', null, 'MEP.FIX'),
  R('IFCPIPESEGMENT IFCFLOWSEGMENT', /copper|cobre|\bcu\b/, 'MEP.PCU'),
  R('IFCPIPESEGMENT IFCFLOWSEGMENT', /cast iron|hierro fundido|\bci\b|no.hub/, 'MEP.PCI'),
  R('IFCPIPESEGMENT IFCFLOWSEGMENT', /steel|acero|galvan|black|sch(edule)? ?40 steel/, 'MEP.PST'),
  R('IFCDUCTSEGMENT', null, 'MEP.DCT'),
  R('IFCFLOWSEGMENT', /duct|ducto/, 'MEP.DCT'),
  R('IFCPIPESEGMENT IFCFLOWSEGMENT', null, 'MEP.PPV'),
  R('IFCPIPEFITTING', null, 'MEP.PFT'),
  R('IFCDUCTFITTING', null, 'MEP.DFT'),
  R('IFCFLOWFITTING', /duct/, 'MEP.DFT'),
  R('IFCFLOWFITTING', null, 'MEP.PFT'),
  R('IFCAIRTERMINAL', null, 'MEP.AIR'),
  R('IFCFLOWTERMINAL', /diffuser|grille|register|air/, 'MEP.AIR'),
  R('IFCVALVE IFCFLOWCONTROLLER', null, 'MEP.VLV'),
  R('IFCPUMP IFCTANK IFCFAN IFCUNITARYEQUIPMENT IFCBOILER IFCCHILLER IFCAIRTOAIRHEATRECOVERY IFCCOIL IFCENERGYCONVERSIONDEVICE IFCFLOWMOVINGDEVICE IFCFLOWSTORAGEDEVICE IFCFLOWTREATMENTDEVICE IFCDISTRIBUTIONCONTROLELEMENT', null, 'MEP.EQ'),
  R('IFCLIGHTFIXTURE IFCLAMP', null, 'MEP.LGT'),
  R('IFCCABLECARRIERSEGMENT IFCCABLESEGMENT', null, 'MEP.CBL'),
  R('IFCCABLECARRIERFITTING IFCCABLEFITTING', null, 'X.INC'),
  R('IFCOUTLET IFCSWITCHINGDEVICE IFCELECTRICDISTRIBUTIONBOARD IFCPROTECTIVEDEVICE IFCJUNCTIONBOX IFCELECTRICMOTOR IFCELECTRICGENERATOR IFCTRANSFORMER IFCSENSOR IFCALARM IFCCOMMUNICATIONSAPPLIANCE IFCAUDIOVISUALAPPLIANCE IFCELECTRICFLOWSTORAGEDEVICE', null, 'MEP.ELE'),
  R('IFCFLOWTERMINAL', null, 'MEP.FIX'),
  // appliances, casework, furniture, site
  R(null, /elevator door|hoistway|cab interior/, 'X.INC'),
  R(null, /refrigerator|fridge|washer|dryer|dishwasher|\brange\b|\boven\b|cook ?top|microwave|nevera|lavadora|estufa|horno|appliance|\bhood\b/, 'FIN.APP'),
  R(null, /downspout|scupper|roof hatch|gutter|bajante|g[aá]rgola/, 'ENV.DSP'),
  R(null, /trash|waste can|container|cash register|changing station|ladder|locker|fire extinguisher|bike rack/, 'FIN.SPC'),
  R(null, /brace|bracket|lintel|embed|anchor plate|base plate|misc(ellaneous)? metal/, 'STR.STL'),
  R('IFCELECTRICAPPLIANCE', null, 'FIN.APP'),
  R(null, /kitchenette/, 'FIN.KIT'),
  R(null, /counter ?top|countertop|mes[oó]n|meson/, 'FIN.CTR'),
  R(null, /cabinet|vanity|casework|gabinete|mueble de|closet system|wardrobe/, 'FIN.CAB'),
  R(null, /shelving|shelf|closet|estante|repisa/, 'FIN.SHL'),
  R(null, /sweep|base_|baseboard|crown|trim|casing|molding|moulding|cornice|guardaescoba|cornisa|reveal|fascia|gutter|canal/, 'FIN.TRM'),
  R(null, /rpc tree|\btree|[aá]rbol|palm/, 'SIT.TRE'),
  R(null, /rpc|shrub|plant|grass|flower|arbusto|planta/, 'SIT.SHR'),
  R(null, /bench|bike|bollard|banca|bicicletero|site furn|planter|matera/, 'SIT.FUR'),
  R(null, /solar|photovolta/, 'ENV.PV'),
  R(null, /chair|stool|silla|taburete/, 'FIN.CHR'),
  R(null, /table|desk|mesa|escritorio/, 'FIN.TBL'),
  R(null, /mirror|grab bar|toilet paper|towel|accessor|sign|espejo|toallero|dispenser|partition stall/, 'FIN.SPC'),
  R('IFCFURNITURE IFCFURNISHINGELEMENT IFCSYSTEMFURNITUREELEMENT', null, 'FIN.FUR'),
  R('IFCGEOGRAPHICELEMENT', null, 'SIT.SHR'),
  R('IFCCHIMNEY IFCSHADINGDEVICE', null, 'ENV.SOF'),
  R(null, null, 'X.UNK'),
];

/* derived steel weight (kg per metre) from a section name: W18x55 = 55 lb/ft; 16K6 bar joist ~ 0.16*depth + 0.55*chord + 1.5 lb/ft */
export function steelKgPerM(text) {
  let m = /\bw ?(\d{1,2}) ?x ?(\d{1,3}(?:\.\d+)?)/i.exec(text); if (m) return +m[2] * 1.48816;
  m = /\b(\d{1,2})k(\d{1,2})\b/i.exec(text); if (m) return (0.16 * +m[1] + 0.55 * +m[2] + 1.5) * 1.48816;
  m = /\b(?:ipe|hea|heb|upn)\s?(\d{2,3})/i.exec(text); if (m) return /ipe/i.test(m[0]) ? 0.0025 * m[1] * m[1] - 0.05 * m[1] + 10 : 0.0028 * m[1] * m[1] + 0.2 * m[1];
  return 0;
}
export const STEEL_DENSITY = 7850;
