"""Execute in background Blender. See tools/circuits/build.sh."""
import sys,os
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from road import Circuit
scene=Circuit(sys.argv[-1])
scene.road()
from structures import structures
structures(scene)
from landmarks import landmarks
landmarks(scene)
from landscape import landscape
landscape(scene)
if getattr(scene,'lights',None):scene.meta['floodlights']=scene.lights
scene.builder.export(bool(os.environ.get('SAVE_BLEND')))
