"""Validate portable schemas against actual app data with the installed jsonschema package.

Run from the repository with: python tests/validate-schemas.py
This is a standalone development check and adds no frontend or npm dependency.
"""
import copy
import json
from pathlib import Path
import subprocess

from jsonschema import Draft202012Validator, FormatChecker
from referencing import Registry, Resource

ROOT = Path(__file__).resolve().parents[1]
schema_paths = sorted((ROOT / "public/schema").glob("*.v1.schema.json"))
schemas = {path.name.split(".")[0]: json.loads(path.read_text()) for path in schema_paths}
registry = Registry()
for schema in schemas.values():
    Draft202012Validator.check_schema(schema)
    registry = registry.with_resource(schema["$id"], Resource.from_contents(schema))
validators = {
    name: Draft202012Validator(schema, registry=registry, format_checker=FormatChecker())
    for name, schema in schemas.items()
}

script = """
import { tracks } from './src/data/index.ts';
import { TURN_GUIDES } from './src/data/guides.ts';
import { vehicleProfiles, defaultLineSetup, simulateLap, createElevationProfileTemplate, applyElevationProfile, configurationFromVehicle } from './src/model/index.ts';
import { exportPreset } from './src/lib/persistence.ts';
const session = {
  schemaVersion: 1, trackId: tracks[0].id, vehicleId: vehicleProfiles[0].id, activeDirection: 'forward',
  setupsByDirection: {
    forward: {base:defaultLineSetup('forward'),candidate:defaultLineSetup('forward')},
    reverse: {base:defaultLineSetup('reverse'),candidate:defaultLineSetup('reverse')},
  },
};
session.setupsByDirection.forward.candidate.corners[tracks[0].corners[0].id] = {apexShift:.12, brakeUtilization:-.2};
const study = JSON.parse(exportPreset({id:'schema-check',name:'Schema check',updatedAt:new Date().toISOString(),session}));
const configurations=vehicleProfiles.map(vehicle=>configurationFromVehicle(vehicle));
const configuredStudy=structuredClone(study);
configuredStudy.session.vehicleConfiguration=configurations[0];
const results = ['forward','reverse'].map(direction=>({
  format:'smartrace-lap',schemaVersion:1,result:simulateLap(tracks[0],vehicleProfiles[0],defaultLineSetup(direction)),
}));
const elevation = createElevationProfileTemplate(tracks[0]);
elevation.metadata.datum = {type:'local',name:'Synthetic schema fixture'};
elevation.metadata.registration = {method:'manual-stations',verified:true,notes:'Synthetic contract check; not measured track data.'};
elevation.samples.forEach(p=>{p.elevationM=3*Math.sin(p.u*Math.PI*2)});
elevation.sources = [{id:'schema-fixture',title:'Synthetic contract fixture',url:'https://example.org/schema-fixture',accessed:'2026-11-16',supports:['elevation']}];
const elevatedTrack = applyElevationProfile(tracks[0], elevation);
elevatedTrack.distanceBoards = [{id:'test-board',cornerId:tracks[0].corners[0].id,direction:'forward',distanceM:100,side:'right',quality:'estimated'}];
elevatedTrack.georeference = {horizontalCrs:'Synthetic test CRS',localToProjected:[1,0,0,1,0,0],registration:'estimated',sourceIds:['schema-fixture']};
console.log(JSON.stringify({tracks:[...tracks,elevatedTrack],elevation,vehicles:vehicleProfiles,configurations,guides:TURN_GUIDES,study,configuredStudy,results}));
"""
completed = subprocess.run(
    ["node", "--import", "tsx", "--input-type=module", "-e", script],
    cwd=ROOT, check=True, capture_output=True, text=True,
)
fixtures = json.loads(completed.stdout)
checks = 0
for name, items in [
    ("track", fixtures["tracks"]),
    ("vehicle", fixtures["vehicles"]),
    ("guides", [fixtures["guides"]]),
    ("study", [fixtures["study"], fixtures["configuredStudy"]]),
    ("vehicle-configuration", fixtures["configurations"]),
    ("result", fixtures["results"]),
    ("elevation", [fixtures["elevation"]]),
]:
    for item in items:
        validators[name].validate(item)
        checks += 1

# Generated optimization records must remain portable and direction-consistent.
optimization_catalog = json.loads((ROOT / "src/data/optimized-setups.json").read_text())
validators["optimized-setups"].validate(optimization_catalog)
checks += 1
if optimization_catalog["records"]:
    mismatched = copy.deepcopy(optimization_catalog)
    mismatched["records"][0]["setup"]["direction"] = "reverse" if mismatched["records"][0]["direction"] == "forward" else "forward"
    assert list(validators["optimized-setups"].iter_errors(mismatched)), "Mismatched optimization direction was accepted"
    checks += 1

# Additive steering fields preserve older v1 vehicle and result payloads.
legacy_vehicle = copy.deepcopy(fixtures["vehicles"][0])
legacy_vehicle.pop("wheelbaseM", None)
legacy_vehicle.pop("steeringRatio", None)
legacy_vehicle.pop("cgHeightM", None)
legacy_vehicle.pop("staticFrontWeightFraction", None)
legacy_vehicle.pop("frontAeroFraction", None)
validators["vehicle"].validate(legacy_vehicle)
legacy_result = copy.deepcopy(fixtures["results"][0])
legacy_result["result"].pop("steeringModel", None)
for sample in legacy_result["result"]["samples"]:
    sample.pop("roadWheelDeg", None)
    sample.pop("steeringWheelDeg", None)
    sample.pop("friction", None)
validators["result"].validate(legacy_result)
checks += 2


def rejects(name, payload):
    global checks
    assert not validators[name].is_valid(payload), f"{name} accepted an invalid fixture"
    checks += 1


bad = copy.deepcopy(fixtures["study"])
bad["session"]["setupsByDirection"]["forward"]["base"]["direction"] = "reverse"
rejects("study", bad)
bad = copy.deepcopy(fixtures["study"])
bad["session"]["setupsByDirection"]["forward"]["candidate"]["corners"]["T1"] = {"apexShift": 0.71}
rejects("study", bad)
bad = copy.deepcopy(fixtures["study"])
bad["session"]["setupsByDirection"]["reverse"]["candidate"]["corners"]["__proto__"] = {}
rejects("study", bad)
bad = copy.deepcopy(fixtures["results"][0])
bad["result"]["setup"]["direction"] = "reverse"
rejects("result", bad)
bad = copy.deepcopy(fixtures["vehicles"][0])
bad["wheelbaseM"] = 0
rejects("vehicle", bad)
bad = copy.deepcopy(fixtures["results"][0])
bad["result"]["steeringModel"]["steeringRatio"] = 0
rejects("result", bad)
bad = copy.deepcopy(fixtures["results"][0])
bad["result"]["samples"][0]["steeringWheelDeg"] = "left"
rejects("result", bad)
bad = copy.deepcopy(fixtures["results"][0])
bad["result"]["samples"][0]["throttlePct"] = 101
rejects("result", bad)
bad = copy.deepcopy(fixtures["results"][0])
del bad["result"]["samples"][0]["friction"]["front"]
rejects("result", bad)
bad = copy.deepcopy(fixtures["results"][0])
bad["result"]["samples"][0]["friction"]["model"] = "aggregate"
rejects("result", bad)
bad = copy.deepcopy(fixtures["results"][0])
bad["result"]["samples"][0]["friction"]["total"]["utilization"] = -1
rejects("result", bad)
aggregate_result = copy.deepcopy(fixtures["results"][0])
for sample in aggregate_result["result"]["samples"]:
    snapshot = sample["friction"]
    snapshot["model"] = "aggregate"
    snapshot["limitingAxle"] = "total"
    snapshot["utilization"] = snapshot["total"]["utilization"]
    snapshot.pop("front")
    snapshot.pop("rear")
validators["result"].validate(aggregate_result)
checks += 1
bad = copy.deepcopy(fixtures["results"][0])
del bad["result"]["samples"][0]["timeS"]
rejects("result", bad)
bad = copy.deepcopy(fixtures["guides"])
del bad[next(iter(bad))]["reverse"]
rejects("guides", bad)
bad = copy.deepcopy(fixtures["elevation"])
bad["metadata"]["registration"]["verified"] = False
rejects("elevation", bad)
bad = copy.deepcopy(fixtures["elevation"])
del bad["metadata"]["datum"]
rejects("elevation", bad)
bad = copy.deepcopy(fixtures["elevation"])
bad["sources"][0]["supports"] = ["layout"]
rejects("elevation", bad)
bad = copy.deepcopy(fixtures["elevation"])
bad["samples"][0]["elevationM"] = 1e40
rejects("elevation", bad)
bad = copy.deepcopy(fixtures["tracks"][-1])
bad["distanceBoards"][0]["distanceM"] = 0
rejects("track", bad)
bad = copy.deepcopy(fixtures["configurations"][0])
bad["parameters"]["massKg"] = 1e20
rejects("vehicle-configuration", bad)
bad = copy.deepcopy(fixtures["configurations"][0])
del bad["parameters"]["cgHeightM"]
rejects("vehicle-configuration", bad)
bad = copy.deepcopy(fixtures["configuredStudy"])
bad["session"]["vehicleConfiguration"]["parameters"]["staticFrontWeightFraction"] = 1
rejects("study", bad)
bad = copy.deepcopy(fixtures["tracks"][-1])
bad["timingSectors"] = [{"id":"invalid","label":"Invalid","startU":0,"endU":1,"quality":"estimated"}]
rejects("track", bad)

# Catalog references are semantic invariants that JSON Schema cannot resolve by itself.
for track in fixtures["tracks"]:
    known_corners = {corner["id"] for corner in track["corners"]}
    known_sources = {source["id"] for source in track["sources"]}
    for guides in fixtures["guides"].get(track["id"], {}).values():
        assert set(guides) <= known_corners
        for guide in guides.values():
            assert set(guide.get("sourceIds", [])) <= known_sources
    checks += 1

print(f"Validated {len(schemas)} schemas and {checks} payload/semantic checks; no new dependency installed.")
