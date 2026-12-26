# Ceiba Building

The sample project of [New BIM 5D](https://zeromouseclicks.com/apps/new-bim-5d/?sample): an original three-storey building, designed for this
repository and written by code. Café and coworking on the ground floor, three apartments above, a roof terrace, solar panels, and the street in front.

It is a federated project: six IFC4 files that share axes, levels and origin.

| File | What is in it |
| --- | --- |
| `ceiba-architecture.ifc` | façade, partitions, doors, windows, finishes, rooms, furniture, lift |
| `ceiba-structure.ifc` | footings, columns, beams, slabs, core walls, stairs |
| `ceiba-plumbing.ifc` | cold and hot water, sanitary, vent and storm pipes, fixtures, tanks and pumps |
| `ceiba-electrical.ifc` | boards, trays, conduits, lights, outlets, solar panels, battery, car chargers |
| `ceiba-hvac.ifc` | fan coils, ducts, grilles, refrigerant pipes, heat recovery unit |
| `ceiba-site.ifc` | ground, street, sidewalk, plaza, parking, trees, benches |

The files are in `docs/apps/new-bim-5d/samples/ceiba/`. To change the building, edit the discipline's module and run:

    pip install ifcopenshell
    python build.py            # writes the six files, always with the same ids
    python check.py --rules    # valid IFC4? any pipe or duct through a beam, a column or another service?

After a change, raise `v` and update `size` (total bytes) in `SAMPLE`, in `docs/apps/new-bim-5d/app.js`.

It is a demonstration model, not a design for construction. Same licence as the repository (Apache 2.0).
