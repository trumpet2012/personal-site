# Mama Holliday's old house: the design

This folder is the main copy of the 3D design. The website's model is built from it.

| Path | What it is |
| --- | --- |
| `project/` | The design: 227 parts (`*.part.txt`), 42 meshes (`*.stl.txt`) and the assembly that places them (`main.asm.txt`). The other 7 files hold the 3D Builds app's title, tabs, views and preview. |
| `shapes/` | Saved triangles for the parts that are written as code, one STL file for each body. `made-from.json` records which version of each part they came from. |
| `page.json` | The words, stages, photos and matched cameras that the photo page shows. |
| `source/build.py` | Builds `model.json` and `data.json`. |
| `source/shapes.py` | Makes `shapes/` again after a code part changes. |

## Units and directions

- One model unit is 1.15 inches. x runs east, y runs to the back and z is up. The house front faces -y. The origin is the front west corner of the old house.
- In a part, sizes are in mm. `k = 29.21` is one model unit in mm.
- The parts that start with `y00_` are the brick house. They use `k = 25.4` (inches) and have their own axes. `build.py` puts them in place. The evergreen is the one exception.
- Numbers inside a `*.stl.txt` mesh are in inches. The file is an STL file in base64.
- Numbers inside a `shapes/*.stl` file are in mm.

## Stages

| Id | Stage |
| --- | --- |
| `y50` | 1950s-60s |
| `y76` | August 1976 |
| `y90` | About 1990 |
| `y95` | September 1995 |
| `y98` | July 1998 |
| `jan00` | January 2000, the brick house going up |
| `y00` | Since 2000, the brick house |

The `y00_frame_` parts are the walls, lumber and yard of January 2000.

A part whose name starts with `y50_`, `y76_`, `y90_`, `y95_` or `y00_` shows only in the stages that list it under `show` in `page.json`. Any other part shows in every stage that does not list it under `hide`.

## Change something

**A caption, a stage or a photo.** Edit `page.json`. Then rebuild.

**A color.** Edit the line `color "#......"` in the `.part.txt` file. Then rebuild. The 3D Builds program is not needed. Some colors come from `source/build.py` instead:

- The brick of the brick house (`y00_brick_walls`, `y00_brick_gable`, `y00_sills`, `y00_oak_ring`) is one color, sampled from the photos.
- The grooves between the wall boards of the old house are one color.
- `dirt_dark` and `field` are blended with the ground next to them.
- A color for one feature of a part, such as `color laps.walls`, shows only in the 3D Builds app.

**A title.** Edit the name after `part`. Then rebuild. The words in a title choose the surface the page draws, such as tin, brick or boards. The list is `SURFACE` in `source/build.py`. Keep these words, because the photo page finds the parts by them:

- `Insect screens`, the full title
- `Oak leaves` and `Trees behind`, at the start of a title
- `Grass` or `grass`, in the titles of the lawn parts

**A position.** `build.py` reads only the seats of the windows and the east chimney (`frame ..._seat`) from `main.asm.txt`. The brick house stands at `Y00_PLACE` in `source/build.py`, because the assembly keeps it underground. To move any other part, change its shape.

**A mesh part** (it has a `.stl.txt` file). Replace the `.stl.txt` file. To open one in a 3D program, decode it first:

```bash
base64 -D < project/bushes.stl.txt > bushes.stl
```

To put it back:

```bash
base64 < bushes.stl | tr -d '\n' > project/bushes.stl.txt
```

**A code part** (it has no `.stl.txt` file). Edit the `.part.txt` file, then run `shapes.py`. This step needs the 3D Builds program and Node 22 or later. The program is not in this repo. It is the `artifact-type` folder of a 3D Builds artifact.

```bash
python source/shapes.py path/to/artifact-type/cli.mjs
```

`build.py` stops and names the parts if you skip this step.

## Rebuild the website's model

You need Python with numpy, scipy and Pillow. Run these from this folder.

1. Build `model.json` and `data.json` for the photo page:

   ```bash
   python source/build.py ..
   ```

2. Build the walkable farm from those two files:

   ```bash
   python ../explore/source/pack.py ../explore/yard.bin
   ```

   This also writes a check picture, `gmap.png`, in the current folder. Delete it.

To try a change without touching the live files, give `build.py` another folder.
