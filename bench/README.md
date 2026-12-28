# Furniture bench

How well does Zero Mouse Clicks read the furniture and fixtures of a brochure? This folder answers with numbers instead of impressions.

- `labels/*.json`: pieces marked by hand on real and example plans: type, box (pixels of the original image), and where the front faces (`N`, `S`, `E`, `W` in the image; `null` when it does not apply).
- `eval.py`: runs the full pipeline on each labelled plan and reports, per type, whether the model saw the piece, whether it was drawn in place with the right type, whether it faces the right way, and the size error of the drawn block. Writes `results.md`, `results.json` and one overlay per plan (green = label, red = drawn).
- `prelabel.py`: writes the pipeline's own pieces as a label file, to correct instead of starting from zero.
- `label.html`: a small page to draw and correct labels in the browser (open it from disk; nothing is uploaded).
- `RESULTS.md`: the latest run.

```bash
python bench/eval.py --images path/to/developer/plans --out bench/results
python bench/prelabel.py my_plan.jpg --area 51 -o bench/labels/my_plan.json   # then fix it in label.html
```

## Space names

`spaces.py` checks that each space gets the right name (kitchen, bedroom, bathroom...). `spaces.json` has a point and the right use for 83 spaces in 10 plans. Each plan runs four times: right area, area 12 % low, area 15 % high, and phone size.

```bash
python bench/spaces.py --images path/to/developer/plans
```

| | Before | Object reader | Object and wall readers |
|---|---|---|---|
| Right area | | 83 of 83 | 82 of 83 |
| Wrong area (12 % low, 15 % high) | | 163 of 166 | 162 of 166 |
| Phone size | | 75 of 83 | 75 of 83 |
| **All** | **216 of 332 (65 %)** | **321 of 332 (97 %)** | **319 of 332 (96 %)** |

The rules were tuned on these same plans, so expect less on a new brochure. The wall reader does not help here: it was made for the plans below, whose walls are grey or taupe. They are public brochures and are not in the repository. Right area:

| | Object reader | Object and wall readers |
|---|---|---|
| 7 plans with grey walls (looked at while the wall reader was made) | 29 of 63 (46 %) | **58 of 63 (92 %)** |
| the same, phone size | 32 of 63 | 57 of 63 |
| 4 plans kept apart and run only once, at the end | 23 of 30 | **27 of 30 (90 %)** |
| the same, phone size | 27 of 30 | 27 of 30 |

What still fails is mostly a space with no wall or door drawn between it and the next one. Outdoor stairs and car parks can also come out as rooms.

**Images from developers are not in this repository.** They belong to their owners: the labels keep only the file name and coordinates, and the images stay on your own disk (`bench/images/` is ignored by git). They are used to *measure*, never to train. The example plan (`docs/img/brochure.jpg`) is the project's own render and is included.

Types: `bed, nightstand, desk, chair, armchair, sofa, coffee_table, side_table, tv_unit, dining_table, stool, plant, fridge, cooktop, sink, washer, toilet, lavatory, shower, bathtub`.
