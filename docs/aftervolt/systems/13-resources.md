# 13 Resource economy and extraction

**Start in M1 with ore and farm inputs. Expand through M6 and beyond.** Resource geography determines where the crew builds, what it imports, and when it expands.

| Resource family | Acquisition | Industrial role | Constraint |
| --- | --- | --- | --- |
| Scrap and ferrous feedstock | Salvage yards and deposits | Frames, plates, fasteners | Salvage sites exhaust. Extraction requires travel, access and eventually power. |
| Conductive minerals | Outlying seams and trade | Conductors, motors, high-current connections | Distance and competing electrical demand |
| Canal water and brine | Intakes and pumps | Irrigation, cooling, electrolyte and process washing | Intake capacity, treatment and discharge |
| Biomass and crops | Hydroponics, plots and industrial cultures | Food, feedstock, filter media | Land, light, water and competing food use |
| Resins and solvents | Chemical processing and imports | Insulation, seals, membranes and coatings | Co-products, tank space and transport |
| Glass and ceramics | Mineral feedstock and kilns | Optics, insulators and high-temperature equipment | Heat and specialized machinery |
| Reclaimed material | Dismantling, sorting and reprocessing | Secondary supply and waste recovery | Variable feedstock, recovery losses and processing capacity |

Deposits track remaining quantity, extraction access and yield. Renewable sources track draw rate and recharge where applicable. Extraction declares explicit source, output and labor or equipment requirements. Count all extraction, import, processing, consumption, export and disposal in stock accounting. Give fluids fixed integer volume units, separate tanks and typed ports. Begin with a capacity-based pipe network before considering physical pressure. Define pipe mixing rules and flushing explicitly.

Resource planning uses free stock, allocated stock, recoverable cargo, scheduled deliveries, forecast demand and accessible deposits. Treat estimates as dated observations. Jobs and construction must commit against real reservations. When local supply tightens, agents can compare recovery, efficiency improvements, imports and expansion. Author starting districts with a reachable bootstrap path and a recovery path after depletion or shutdown.

**Accept when** a finite source runs out without creating material, imports can bridge the shortage through a real delivery, and limited water or tank space visibly constrains at least two competing processes.

