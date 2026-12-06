import { a, p } from "./helpers";

export const GEN_CHEM = [
  p("noble-gas", "Name a noble gas.", [
    a("Helium", 1, "He"), a("Neon", 1, "Ne"), a("Argon", 2, "Ar"), a("Krypton", 2, "Kr"),
    a("Xenon", 2, "Xe"), a("Radon", 3, "Rn"), a("Oganesson", 5, "Og", "ununoctium"),
  ], "Element name or symbol."),
  p("alkali", "Name an alkali metal.", [
    a("Lithium", 1, "Li"), a("Sodium", 1, "Na"), a("Potassium", 1, "K"),
    a("Rubidium", 3, "Rb"), a("Cesium", 3, "Cs", "caesium"), a("Francium", 4, "Fr"),
  ], "Element name or symbol. Hydrogen doesn't count."),
  p("halogen", "Name a halogen.", [
    a("Fluorine", 1, "F"), a("Chlorine", 1, "Cl"), a("Bromine", 2, "Br"), a("Iodine", 2, "I"),
    a("Astatine", 4, "At"), a("Tennessine", 5, "Ts"),
  ]),
  p("strong-acid", "Name one of the strong acids.", [
    a("Hydrochloric acid", 1, "HCl", "hydrochloric"), a("Sulfuric acid", 1, "H2SO4", "sulfuric", "sulphuric acid"),
    a("Nitric acid", 1, "HNO3", "nitric"), a("Hydrobromic acid", 2, "HBr", "hydrobromic"),
    a("Hydroiodic acid", 3, "HI", "hydroiodic", "hydriodic acid"), a("Perchloric acid", 2, "HClO4", "perchloric"),
    a("Chloric acid", 4, "HClO3", "chloric"),
  ], "Name or formula."),
  p("latin-symbol", "Name an element whose symbol doesn't come from its English name.", [
    a("Sodium (Na)", 1, "sodium", "Na", "natrium"), a("Potassium (K)", 1, "potassium", "K", "kalium"),
    a("Iron (Fe)", 1, "iron", "Fe", "ferrum"), a("Gold (Au)", 1, "gold", "Au", "aurum"),
    a("Silver (Ag)", 2, "silver", "Ag", "argentum"), a("Lead (Pb)", 2, "lead", "Pb", "plumbum"),
    a("Mercury (Hg)", 2, "mercury", "Hg", "hydrargyrum"), a("Copper (Cu)", 2, "copper", "Cu", "cuprum"),
    a("Tin (Sn)", 3, "tin", "Sn", "stannum"), a("Tungsten (W)", 3, "tungsten", "W", "wolfram"),
    a("Antimony (Sb)", 4, "antimony", "Sb", "stibium"),
  ]),
  p("vsepr", "Name a VSEPR molecular geometry.", [
    a("Linear", 1), a("Trigonal planar", 1), a("Tetrahedral", 1), a("Bent", 1, "angular", "v-shaped"),
    a("Trigonal pyramidal", 2), a("Trigonal bipyramidal", 2), a("Octahedral", 2),
    a("Seesaw", 3, "see-saw", "disphenoidal"), a("T-shaped", 3, "t shape"), a("Square planar", 3),
    a("Square pyramidal", 4), a("Pentagonal bipyramidal", 5),
  ]),
  p("gas-law", "Name a gas law (or the person it's named for).", [
    a("Ideal gas law", 1, "PV=nRT", "pv nrt"), a("Boyle's law", 1, "boyle"), a("Charles's law", 1, "charles", "charle"),
    a("Avogadro's law", 2, "avogadro"), a("Gay-Lussac's law", 2, "gay lussac", "gaylussac"),
    a("Combined gas law", 2, "combined"), a("Dalton's law of partial pressures", 2, "dalton", "partial pressures"),
    a("Graham's law of effusion", 3, "graham", "effusion", "graham law of diffusion"),
    a("Van der Waals equation", 3, "van der waals", "vdw"), a("Henry's law", 4, "henry"),
    a("Amontons's law", 5, "amontons", "amonton"),
  ]),
  p("colligative", "Name a colligative property.", [
    a("Freezing point depression", 1, "freezing point lowering"), a("Boiling point elevation", 1, "boiling point raising"),
    a("Osmotic pressure", 2, "osmosis"), a("Vapor pressure lowering", 3, "vapour pressure lowering", "vapor pressure depression", "raoult"),
  ]),
  p("imf", "Name a type of intermolecular force.", [
    a("Hydrogen bonding", 1, "hydrogen bond", "h bonding", "h-bond"),
    a("London dispersion forces", 1, "london", "dispersion", "ldf", "london forces", "instantaneous dipole induced dipole"),
    a("Dipole–dipole", 1, "dipole dipole", "keesom"), a("Ion–dipole", 3, "ion dipole"),
    a("Dipole–induced dipole", 4, "dipole induced dipole", "debye"), a("Ion–induced dipole", 5, "ion induced dipole"),
  ]),
  p("state-function", "Name a thermodynamic state function.", [
    a("Enthalpy", 1, "H"), a("Entropy", 1, "S"), a("Gibbs free energy", 1, "gibbs", "G", "free energy"),
    a("Internal energy", 2, "U", "E"), a("Temperature", 2, "T"), a("Pressure", 2, "P"),
    a("Volume", 3, "V"), a("Helmholtz free energy", 4, "helmholtz", "A"), a("Density", 4),
  ], "Not heat or work — those are path functions."),
  p("polyatomic", "Name a polyatomic ion.", [
    a("Sulfate", 1, "SO4"), a("Nitrate", 1, "NO3"), a("Ammonium", 1, "NH4"), a("Phosphate", 1, "PO4"),
    a("Carbonate", 1, "CO3"), a("Hydroxide", 1, "OH"), a("Acetate", 2, "CH3COO", "C2H3O2", "ethanoate"),
    a("Bicarbonate", 2, "hydrogen carbonate", "HCO3"), a("Cyanide", 2, "CN"), a("Hydronium", 2, "H3O"),
    a("Nitrite", 3, "NO2"), a("Sulfite", 3, "SO3"), a("Permanganate", 3, "MnO4"), a("Chromate", 3, "CrO4"),
    a("Dichromate", 3, "Cr2O7"), a("Hypochlorite", 3, "ClO"), a("Chlorate", 3, "ClO3"), a("Perchlorate", 3, "ClO4"),
    a("Chlorite", 4, "ClO2"), a("Peroxide", 4, "O2 2-"), a("Thiosulfate", 4, "S2O3"), a("Oxalate", 4, "C2O4"),
    a("Thiocyanate", 4, "SCN"), a("Hydrogen sulfate", 4, "bisulfate", "HSO4"),
    a("Hydrogen phosphate", 4, "HPO4"), a("Dihydrogen phosphate", 4, "H2PO4"), a("Cyanate", 5, "OCN"),
  ]),
  p("decay", "Name a mode of radioactive decay.", [
    a("Alpha decay", 1, "alpha", "α"), a("Beta-minus decay", 1, "beta", "beta minus", "β", "beta decay"),
    a("Gamma emission", 1, "gamma", "gamma decay", "γ"), a("Positron emission", 2, "beta plus", "β+", "positron"),
    a("Electron capture", 3, "K capture"), a("Spontaneous fission", 4, "fission"),
    a("Neutron emission", 4), a("Internal conversion", 5), a("Proton emission", 5),
    a("Double beta decay", 5, "double beta"), a("Cluster decay", 5, "cluster"),
  ]),
  p("metalloid", "Name a metalloid.", [
    a("Silicon", 1, "Si"), a("Boron", 2, "B"), a("Germanium", 2, "Ge"), a("Arsenic", 2, "As"),
    a("Antimony", 3, "Sb"), a("Tellurium", 3, "Te"), a("Polonium", 4, "Po"), a("Astatine", 5, "At"),
  ]),
  p("atomic-model", "Name a scientist known for a model of the atom or a key atomic discovery.", [
    a("Dalton", 1, "john dalton"), a("Thomson", 1, "j j thomson", "jj thomson"), a("Rutherford", 1, "ernest rutherford"),
    a("Bohr", 1, "niels bohr"), a("Democritus", 2), a("Schrödinger", 2, "schrodinger", "schroedinger"),
    a("Heisenberg", 2), a("Chadwick", 3, "james chadwick"), a("Millikan", 3, "robert millikan"),
    a("de Broglie", 3, "debroglie", "broglie"), a("Planck", 3, "max planck"), a("Pauli", 4),
    a("Moseley", 4, "henry moseley"), a("Hund", 4), a("Geiger", 4), a("Marsden", 5), a("Sommerfeld", 5),
  ]),
  p("pressure-unit", "Name a unit of pressure.", [
    a("Atmosphere (atm)", 1, "atm", "atmosphere", "atmospheres"), a("Pascal (Pa)", 1, "pascal", "pa", "kpa", "kilopascal"),
    a("mmHg", 1, "millimeters of mercury", "mm hg", "millimetres of mercury"), a("Torr", 2),
    a("Bar", 2, "millibar", "mbar"), a("psi", 2, "pounds per square inch"),
    a("Inches of mercury", 4, "inhg", "in hg"), a("Barye", 5), a("Pieze", 5),
  ]),
  p("diatomic", "Name an element that exists naturally as a diatomic molecule.", [
    a("Oxygen", 1, "O", "O2"), a("Nitrogen", 1, "N", "N2"), a("Hydrogen", 1, "H", "H2"),
    a("Chlorine", 2, "Cl", "Cl2"), a("Fluorine", 2, "F", "F2"), a("Bromine", 3, "Br", "Br2"), a("Iodine", 3, "I", "I2"),
  ]),
  p("glassware", "Name a piece of lab glassware.", [
    a("Beaker", 1), a("Erlenmeyer flask", 1, "erlenmeyer", "conical flask"), a("Graduated cylinder", 1, "measuring cylinder"),
    a("Test tube", 1), a("Burette", 2, "buret"), a("Pipette", 2, "pipet"), a("Volumetric flask", 2),
    a("Watch glass", 3), a("Separatory funnel", 3, "sep funnel"), a("Round-bottom flask", 3, "rbf", "round bottom"),
    a("Condenser", 3, "liebig condenser"), a("Petri dish", 3), a("Büchner funnel", 4, "buchner", "buchner flask"),
    a("Desiccator", 4), a("Florence flask", 4, "boiling flask"), a("Thiele tube", 5), a("Schlenk flask", 5, "schlenk"),
  ]),
  p("bond-type", "Name a type of chemical bond or bonding model.", [
    a("Covalent", 1), a("Ionic", 1), a("Metallic", 1), a("Polar covalent", 2, "polar"),
    a("Nonpolar covalent", 2, "nonpolar"), a("Sigma bond", 2, "σ bond", "sigma"), a("Pi bond", 2, "π bond", "pi"),
    a("Coordinate covalent", 3, "dative", "coordinate"), a("Double bond", 2), a("Triple bond", 2),
    a("Resonance", 4), a("Delta bond", 5, "δ bond", "delta"), a("Three-center two-electron", 5, "3c-2e", "banana bond"),
  ]),
];
