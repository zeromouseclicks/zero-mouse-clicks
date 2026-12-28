# Model card — Zero Mouse Clicks floor-plan readers

Small semantic-segmentation models used together by `zmc/pipeline.py`.

| File | Classes | Parameters | Size | Input |
|---|---|---|---|---|
| `zmc/models/unet_v2.onnx` | 5 | ~190 k | 0.8 MB | 1×N×N×3 (trained at 640) |
| `zmc/models/unet_v3.onnx` | 5 | ~330 k | 1.3 MB | 1×N×N×3 (trained at 768) |
| `zmc/models/unet_v4.onnx` | 8 | ~330 k | 1.3 MB | 1×N×N×3 (trained at 768) |
| `zmc/models/unet_objects.onnx` | 16 | ~645 k | 2.6 MB | 1×H×W×3 (36 px per metre) |
| `zmc/models/unet_walls.onnx` | 5 | ~645 k | 2.6 MB | 1×H×W×3 (24 to 72 px per metre) |

Classes: `0 background · 1 interior space · 2 wall · 3 door · 4 window` (v2, v3, walls) plus `5 counter/closet/bar · 6 fixed fixture (toilet, sink, cooktop, appliance) · 7 loose furniture` (v4).

**Input**: an RGB image as float32 in 0–255, **BGR channel order** (as read by OpenCV), padded with white to a square whose side N is a multiple of 32 (the input shape is dynamic since 0.2.1: smaller inputs use far less memory, which matters on phones). **Output**: per-pixel logits, shape 1×H×W×classes.

## Architecture

U-Net with depthwise-separable convolutions, five levels, filters (24, 48, 96, 160, 256) for v3/v4 and (16, 32, 64, 128, 192) for v2, bilinear upsampling, batch normalization. Exported with tf2onnx, opset 17.

## Training data

**Synthetic only.** `zmc/synth.py` builds random apartments with rules (recursive room splits, door tree, room types) and draws them in three styles: colored marketing brochure, 3D top view, and black-and-white line drawing. It adds textured floors, furniture, colored and patterned backgrounds, labels, logos and noise. The label of every pixel is exact. No real floor plan and no third-party dataset (such as CubiCasa5k, whose license is non-commercial) was used for training.

Training recipe (v4): 512 px crops, 20 epochs × 600 steps, batch 20 on 2× NVIDIA T4 (Kaggle), fp32, AdamW with cosine decay, class-weighted cross-entropy, random flips. See `training/train_gpu.ipynb`. v2 and v3 were trained with earlier versions of the same generator.

## Evaluation

IoU on 80 fresh plans from the current generator (512 px). This is in-distribution data, so real plans score lower:

| Model | Background | Space | Wall | Door | Window | Counter/closet | Fixture | Furniture |
|---|---|---|---|---|---|---|---|---|
| v2 | 0.90 | 0.83 | 0.73 | 0.48 | 0.65 | | | |
| v3 | 0.91 | 0.85 | 0.92 | 0.81 | 0.90 | | | |
| v4 | 0.89 | 0.79 | 0.84 | 0.77 | 0.83 | 0.87 | 0.87 | 0.95 |

On 9 real marketing plans (not distributed) the evaluation was qualitative. The geometry is recognizable in all of them. Typical errors: dark furniture (kitchen islands) read as walls, white rugs read as background, chairs and cushions read as fixtures. The pipeline averages the three models and corrects much of this with rules.

**Object reader (`unet_objects.onnx`, December 2026).** It names every piece by type: `bed, sofa, dining, chair, table, desk, closet, counter, cooktop, sink, fridge, laundry, toilet, lavatory, shower`. `zmc/objects.py` then names each space by its contents: a cooktop, a sink and a fridge are a kitchen, a bed is a bedroom. Output at half the input size. Trained from scratch on CPU with 38,000 synthetic images (`training/new-cad-objects/`), no real plan. It was checked on 7 brochure plans of a developer it had never seen (61 spaces): 53 right at first. Loose bed covers were read as sofas, so the last round draws beds like that and it now gets 59. Those plans are not used to train, but they did guide that change. Results of the whole program: `bench/README.md`.

**Wall reader (`unet_walls.onnx`, December 2026).** Same classes as v2 and v3, for walls of any colour: the older readers saw almost only black or white walls and lost the grey ones. Same network as the object reader and started from its weights, trained on CPU with 44,000 synthetic images (`training/new-cad-walls/`), no real plan. IoU on fresh synthetic images: wall 0.74, door 0.56, window 0.66. The pipeline draws each plan three times (without this reader, with it as one more vote, and led by it) and keeps the drawing whose spaces fit what is in them (`objects.sense`: a toilet in a living room is a lost wall). Results: `bench/README.md`.

**The four plan readers do not predict furniture types.** Class 7 only says *loose furniture* and class 6 *fixture*; since v0.3 the rules in `zmc/furnish.py` decide the type (bed, sofa, dining table, toilet…), the catalogue size and the facing of each piece. On the furniture bench (`bench/`, 92 hand-labelled pieces in 4 plans: the project's own synthetic example and 3 developer plans used for evaluation only) the models mark 82 % of the pieces and the rules give the right type to 49 % (about 30 % on the developer plans). See `bench/RESULTS.md`.

## Intended use

Drafting a first architectural plan set from a marketing floor plan, for exploration, education, renovation quotes and research. **Not** for construction, permits or legal surveys without verification on site.

## Limitations

The models only know the styles of the generator. Plans with unusual conventions, very low resolution, perspective photos, curved walls or multiple levels fail more often. See the README for pipeline-level limitations.

## License

Apache License 2.0, like the code.
