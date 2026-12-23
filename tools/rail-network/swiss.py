"""Archive the official 3D railway-axis layer near Zürich HB in its native datum."""
import argparse
import io
from pathlib import Path
from urllib.request import Request, urlopen
from zipfile import ZipFile

import shapefile
from pyproj import Transformer

from build import OUT, write

URL = ('https://data.geo.admin.ch/ch.swisstopo.swisstlm3d/swisstlm3d_2026-02/'
       'swisstlm3d_2026-02_2056_5728.shp.zip')
SIZE = 3591345815
ETAG = '"3618b4a91dc66d9113f2c13b03fc7016-69"'
STEM = 'swissTLM3D_TLM_EISENBAHN'
EXTENT_M = 10_500


class RemoteArchive(io.RawIOBase):
    def __init__(self):
        self.offset = 0

    def seekable(self):
        return True

    def readable(self):
        return True

    def tell(self):
        return self.offset

    def seek(self, offset, whence=io.SEEK_SET):
        base = {io.SEEK_SET: 0, io.SEEK_CUR: self.offset, io.SEEK_END: SIZE}
        self.offset = base[whence] + offset
        if self.offset < 0:
            raise ValueError('Negative archive offset')
        return self.offset

    def read(self, length=-1):
        count = SIZE - self.offset if length < 0 else min(length, SIZE - self.offset)
        if count <= 0:
            return b''
        if count > 12_000_000:
            raise ValueError(f'Unexpected archive range length {count}')
        first, last = self.offset, self.offset + count - 1
        request = Request(URL, headers={'Range': f'bytes={first}-{last}', 'If-Match': ETAG})
        with urlopen(request, timeout=30) as response:
            if response.status != 206 or response.headers.get('Content-Range') != f'bytes {first}-{last}/{SIZE}':
                raise ValueError('The Swiss source did not return the requested byte range')
            data = response.read(count + 1)
        if len(data) != count:
            raise ValueError('Truncated archive response')
        self.offset += count
        return data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache', type=Path)
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    files = {ext: args.cache / (STEM + '.' + ext) for ext in ('shp', 'shx', 'dbf', 'prj')}
    if not all(p.is_file() for p in files.values()):
        with ZipFile(RemoteArchive()) as source:
            for ext, file in files.items():
                member = next(n for n in source.namelist() if n.endswith(STEM + '.' + ext))
                file.write_bytes(source.read(member))  # zip CRC is checked by ZipFile.
    transformer = Transformer.from_crs(4326, 2056, always_xy=True)
    x, y = transformer.transform(8.539364, 47.378101)
    reader = shapefile.Reader(str(files['shp']), encoding='utf-8')
    if reader.shapeType != shapefile.POLYLINEZ:
        raise ValueError('Expected a 3D railway-axis layer')
    output = []
    extent = [x - EXTENT_M, y - EXTENT_M, x + EXTENT_M, y + EXTENT_M]
    for row in reader.iterShapeRecords(bbox=extent):
        shape = row.shape
        props = {k: v for k, v in row.record.as_dict().items() if k in {
            'UUID', 'OBJEKTART', 'BAUWERK', 'SPURWEITE', 'NAME', 'GLEISANZAHL',
            'HERKUNFT', 'HERKUNFT_J', 'ERSTELLUNG', 'AENDERUNG'
        }}
        sections, indices = [], [*shape.parts, len(shape.points)]
        for a, b in zip(indices, indices[1:]):
            sections.append([[round(e, 3), round(n, 3), round(z, 3)]
                             for (e, n), z in zip(shape.points[a:b], shape.z[a:b])])
        output.append({'properties': props, 'parts': sections})
    assert len(output) > 100
    write(OUT / 'swiss' / 'zurich-hb-axis.json.gz', {
        'source': URL, 'sourceRelease': 'swissTLM3D 2026-02',
        'attribution': '© swisstopo',
        'terms': 'https://www.swisstopo.admin.ch/en/terms-of-use-free-geodata-and-geoservices',
        'horizontalCrs': 'EPSG:2056', 'verticalCrs': 'EPSG:5728',
        'spatialSelection': {'method': 'feature bounding box overlaps query extent; retain uncut axis',
                             'extentLV95M': extent},
        'axes': output,
        'quality': 'Official 3D railway axes. Separate control layer. No automatic OSM height assignment.'
    })
    print('Zürich swissTLM3D axis features:', len(output), flush=True)


if __name__ == '__main__':
    main()
