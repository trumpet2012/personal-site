# Mama Holliday's old house: the design

This folder is the main copy of the 3D design. The website's model is built from it.

| Path | What it is |
| --- | --- |
| `project/` | The design: 208 parts (`*.part.txt`), 38 meshes (`*.stl.txt`) and the assembly that places them (`main.asm.txt`). The other 7 files hold the 3D Builds app's title, tabs, views and preview. |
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
| `y98` | July 1998 |
| `after` | The house is gone |
| `y00` | Since 2000, the brick house |

A part whose name starts with `y50_`, `y76_`, `y90_` or `y00_` shows only in the stages that list it under `show` in `page.json`. Any other part shows in every stage that does not list it under `hide`.

## Change something

**A color, a title, a caption or a stage.** Edit the `color` or the name in the `.part.txt` file, or edit `page.json`. Then rebuild. The 3D Builds program is not needed. The words in a title also choose the surface the page draws, such as tin, brick or boards. The list is `SURFACE` in `source/build.py`.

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
