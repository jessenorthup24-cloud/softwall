"""Reads what we need of a .glb: meshes, pictures, nodes, clips."""
import io, json, struct
import numpy as np
from PIL import Image
CT = {5120: ('i1', 127), 5121: ('u1', 255), 5122: ('<i2', 32767), 5123: ('<u2', 65535), 5125: ('<u4', 1), 5126: ('<f4', 1)}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
class Glb:
    def __init__(s, f):
        b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
        s.j = json.loads(b[20:20 + n]); s.b = b[28 + n:]
        s.name = {x['name']: i for i, x in enumerate(s.j['nodes'])}
        s.par = {c: i for i, x in enumerate(s.j['nodes']) for c in x.get('children', [])}
    def acc(s, i):
        a = s.j['accessors'][i]; v = s.j['bufferViews'][a['bufferView']]; t, m = CT[a['componentType']]; c = NC[a['type']]
        o = v.get('byteOffset', 0) + a.get('byteOffset', 0); sz = np.dtype(t).itemsize * c; st = v.get('byteStride', sz)
        r = np.lib.stride_tricks.as_strided(np.frombuffer(s.b, np.uint8, offset=o), (a['count'], sz), (st, 1)).copy().view(t).reshape(-1, c)
        return np.maximum(r.astype(np.float64) / m, -1) if a.get('normalized') else r
    def image(s, i):
        v = s.j['bufferViews'][s.j['images'][i]['bufferView']]; o = v.get('byteOffset', 0)
        return Image.open(io.BytesIO(s.b[o:o + v['byteLength']]))
    def pictures(s, material):
        """base, occlusion/roughness/metal, normal of a material, or None for one without pictures (glass)"""
        m = next(x for x in s.j['materials'] if x['name'] == material); p = m['pbrMetallicRoughness']
        if 'baseColorTexture' not in p: return None
        tx = lambda t: s.image(s.j['textures'][t['index']]['source'])
        return tx(p['baseColorTexture']), tx(p['metallicRoughnessTexture']), tx(m['normalTexture'])
    def local(s, i):
        n = s.j['nodes'][i]; x, y, z, w = n.get('rotation', [0, 0, 0, 1])
        R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
        M = np.eye(4); M[:3, :3] = R; M[:3, 3] = n.get('translation', [0, 0, 0]); return M  # scale is left out: it only hides the spent case
    def world(s, n):
        i = s.name[n] if isinstance(n, str) else n; M = s.local(i)
        return s.world(s.par[i]) @ M if i in s.par else M
    def at(s, n): return s.world(n)[:3, 3]
    def prims(s, n):
        x = s.j['nodes'][s.name[n]]
        for p in s.j['meshes'][x['mesh']]['primitives'] if 'mesh' in x else []:
            yield s.j['materials'][p['material']]['name'], {k: s.acc(v) for k, v in p['attributes'].items()}, s.acc(p['indices']).reshape(-1).astype(np.int32)
    def clip(s, name, node, path):
        a = next(x for x in s.j['animations'] if x['name'] == name)
        for c in a['channels']:
            if s.j['nodes'][c['target']['node']]['name'] == node and c['target']['path'] == path:
                q = a['samplers'][c['sampler']]; return s.acc(q['input'])[:, 0], s.acc(q['output'])
