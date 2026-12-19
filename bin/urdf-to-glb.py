"""Convert a SolidCraft URDF and adjacent binary STL meshes to a self-contained GLB."""
import json
import math
import struct
import sys
import xml.etree.ElementTree as ET
from pathlib import Path


def vector(element, key, default="0 0 0"):
    values = list(map(float, (default if element is None else element.get(key, default)).split()))
    if len(values) != 3 or not all(map(math.isfinite, values)):
        raise ValueError(f"Bad {key}")
    return values


def transform(element):
    origin = element.find("origin")
    r, p, y = [a / 2 for a in vector(origin, "rpy")]
    cr, cp, cy = map(math.cos, (r, p, y))
    sr, sp, sy = map(math.sin, (r, p, y))
    return dict(translation=vector(origin, "xyz"), rotation=[
        sr*cp*cy-cr*sp*sy, cr*sp*cy+sr*cp*sy,
        cr*cp*sy-sr*sp*cy, cr*cp*cy+sr*sp*sy])


def convert(source):
    robot = ET.parse(source).getroot()
    nodes, meshes, views, accessors = [], [], [], []
    binary = bytearray()
    cache = {}

    def mesh(filename):
        path = source.parent / filename
        if path.resolve().parent != source.resolve().parent or path.suffix.lower() != ".stl":
            raise ValueError("Use adjacent STL files")
        if path in cache:
            return cache[path]
        data = path.read_bytes()
        count = struct.unpack_from("<I", data, 80)[0]
        if not count or len(data) != 84 + 50 * count:
            raise ValueError(f"Expected binary STL: {path.name}")
        offset = len(binary)
        lo, hi = [math.inf]*3, [-math.inf]*3
        for i in range(count):
            start = 96 + 50*i
            binary.extend(data[start:start+36])
            for j, v in enumerate(struct.unpack_from("<9f", data, start)):
                if not math.isfinite(v):
                    raise ValueError("Non-finite STL vertex")
                k = j % 3
                lo[k], hi[k] = min(lo[k], v), max(hi[k], v)
        cache[path] = len(meshes)
        meshes.append(dict(primitives=[dict(attributes=dict(POSITION=len(accessors)))]))
        accessors.append(dict(bufferView=len(views), componentType=5126, count=count*3,
                              type="VEC3", min=lo, max=hi))
        views.append(dict(buffer=0, byteOffset=offset, byteLength=count*36))
        return cache[path]

    def node(**fields):
        nodes.append(fields)
        return len(nodes)-1

    links = {}
    for link in robot.findall("link"):
        name = link.attrib["name"]
        if name in links:
            raise ValueError("Duplicate link")
        children = []
        links[name] = node(name=name, children=children)
        for i, visual in enumerate(link.findall("visual")):
            part = visual.find("geometry/mesh")
            if part is None:
                raise ValueError("Only mesh visuals are supported")
            children.append(node(name=f"{name}_{i}", mesh=mesh(part.attrib["filename"]),
                                 scale=vector(part, "scale", "1 1 1"), **transform(visual)))

    parents = {}
    for joint in robot.findall("joint"):
        parent = links[joint.find("parent").attrib["link"]]
        child = links[joint.find("child").attrib["link"]]
        if child in parents or joint.find("mimic") is not None:
            raise ValueError("Use animation clips for coupled joints")
        cursor = parent
        while cursor in parents:
            cursor = parents[cursor]
        if cursor == child:
            raise ValueError("Cyclic joint graph")
        parents[child] = parent
        # A fixed frame keeps the axis in joint coordinates after origin RPY.
        name = joint.attrib["name"]
        nodes[parent]["children"].append(node(name=name+"_frame", children=[child], **transform(joint)))
        kind = joint.attrib["type"]
        if kind == "fixed":
            continue
        if kind not in ("continuous", "revolute", "prismatic"):
            raise ValueError(f"Unsupported joint: {kind}")
        slider = kind == "prismatic"
        if kind == "continuous":
            low, high = 0, 360
        else:
            limit = joint.find("limit")
            factor = 1000 if slider else 180/math.pi
            low, high = [float(limit.attrib[k])*factor for k in ("lower", "upper")]
        axis = vector(joint.find("axis"), "xyz", "1 0 0")
        if not any(axis) or not low <= 0 <= high or low >= high:
            raise ValueError(f"Invalid axis or rest pose for {name}")
        nodes[child]["extras"] = dict(inkSpaceJoint=dict(
            name=name, type="slider" if slider else "hinge", axis=axis, min=low, max=high))
    if not meshes:
        raise ValueError("No mesh visuals")
    roots = [i for i in links.values() if i not in parents]
    h = math.sqrt(0.5)
    root = node(rotation=[-h, 0, 0, h], children=roots)
    for item in nodes:
        if item.get("children") == []:
            del item["children"]
    doc = dict(asset=dict(version="2.0"), scene=0, scenes=[dict(nodes=[root])],
               nodes=nodes, meshes=meshes, buffers=[dict(byteLength=len(binary))],
               bufferViews=views, accessors=accessors)
    text = json.dumps(doc, allow_nan=False).encode()
    text += b" " * (-len(text) % 4)
    return (struct.pack("<4sIII4s", b"glTF", 2, 28+len(text)+len(binary), len(text), b"JSON")
            + text + struct.pack("<I4s", len(binary), b"BIN\0") + binary)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("Usage: python3 urdf-to-glb.py assembly.urdf model.glb")
    output = convert(Path(sys.argv[1]))
    with Path(sys.argv[2]).open("xb") as file:
        file.write(output)
