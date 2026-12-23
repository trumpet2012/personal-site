"""Save the triangles of the parts that are written as code, so that build.py can run without the 3D Builds program.

    python shapes.py <cli.mjs>     the program, from a copy of its artifact-type folder. Needs Node 22 or later

Only what changed since the last run is made again. A part with a .stl.txt file already is triangles, so it is left out."""
import hashlib,json,re,shutil,subprocess,sys,tempfile
from concurrent.futures import ThreadPoolExecutor
from threading import Lock
from pathlib import Path
DESIGN=Path(__file__).resolve().parents[1];PROJECT=DESIGN/'project';SHAPES=DESIGN/'shapes';MADE=SHAPES/'made-from.json'
ASM=(PROJECT/'main.asm.txt').read_text()
BODIES=re.findall(r'use (\w+) = part\("(\w+)\.part"',ASM)  # (body, part). A part can be used by more than one body
source=lambda part:(PROJECT/f'{part}.part.txt').read_text()
is_mesh=lambda part:(PROJECT/f'{part}.stl.txt').exists()
def made_from(body,text):
    """a mark of everything that body's triangles depend on: the part and the sizes the assembly gives it, but not its title, color or notes"""
    shape=re.sub(r'(?m)^\s*(//|part "|color |material |(or )?made ).*\n','',text)
    return hashlib.md5((shape+re.search(rf'use {body} = .*',ASM).group(0)).encode()).hexdigest()
def out_of_date():
    made=json.loads(MADE.read_text()) if MADE.exists() else {}
    return [(b,p) for b,p in BODIES if not is_mesh(p) and (made.get(b)!=made_from(b,source(p)) or not (SHAPES/f'{b}.stl').exists())]
def export(cli):
    todo=out_of_date();used=[p for _,p in BODIES];made=json.loads(MADE.read_text()) if MADE.exists() else {};lock=Lock()
    save=lambda:MADE.write_text(json.dumps(dict(sorted(made.items())),indent=0)+'\n')
    text={p:source(p) for p in set(used) if not is_mesh(p)}  # read once, so that each mark is of the text the program saw
    with tempfile.TemporaryDirectory() as tmp:
        # the program reads the whole design each time, so give it a copy without the big meshes
        design=Path(tmp)/'design';design.mkdir()
        for p,t in text.items():(design/f'{p}.part.txt').write_text(t)
        mesh=[b for b,p in BODIES if is_mesh(p)]
        (design/'main.asm.txt').write_text(''.join(l for l in ASM.splitlines(True) if not any(re.search(rf'\b(use {b}|joint at_{b}) ',l) for b in mesh)))
        def one(bp):
            body,part=bp;pick=['--body',body] if used.count(part)>1 or f'"{part}.part")' not in ASM else ['--only',f'{part}.part'];new=Path(tmp)/f'{body}.stl'
            r=subprocess.run(['node',cli,str(design),'--stl',str(new),*pick],capture_output=True,text=True)
            if r.returncode or not new.exists():print('NOT MADE',body,(r.stdout+r.stderr)[-300:]);return
            # no mark while the file changes, so a stop here leaves the part out of date
            with lock:made.pop(body,None);save();shutil.move(new,SHAPES/new.name);made[body]=made_from(body,text[part]);save()
        with ThreadPoolExecutor(6) as e:list(e.map(one,todo))
    for f in SHAPES.glob('*.stl'):
        if f.stem not in {b for b,p in BODIES if not is_mesh(p)}:made.pop(f.stem,None);save();f.unlink()
    left=out_of_date();print(len(todo),'asked for,',len(left),'still out of date')
    if left:sys.exit(1)
if __name__=='__main__':export(sys.argv[1])
