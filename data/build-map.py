#!/usr/bin/env python3
"""Build the browser's metric map from an unmodified OpenStreetMap XML extract."""

import argparse
import itertools
import json
import math
import re
import xml.etree.ElementTree as ET
from pathlib import Path

ORIGIN = (8.92860, 44.40912)
METERS_PER_DEGREE = 111195.08
SOURCE = 'https://api.openstreetmap.org/api/0.6/map?bbox=8.9235,44.4040,8.9342,44.4137'
BUILDING_FIELDS = ('roof:shape', 'roof:height', 'roof:colour', 'roof:material',
                   'building:material', 'building:colour', 'historic', 'layer')
ROAD_FIELDS = ('surface', 'bridge', 'tunnel', 'layer', 'covered', 'foot', 'access')
DEFAULT_WIDTHS = {'motorway': 10, 'trunk': 8, 'primary': 7, 'secondary': 6.8,
                  'tertiary': 6, 'unclassified': 5.4, 'residential': 4.5,
                  'service': 3.4, 'pedestrian': 4.2, 'living_street': 4.2,
                  'footway': 1.8, 'path': 1.4, 'cycleway': 2.4, 'steps': 1.8}
# Key points follow the OSM ways 868417537, 301627279, 868417535, 301627276.
# The endpoints are placed in the actual quay and square pedestrian areas.
WALK = [[-78, -44], [-20, -41.79], [45.02, -31.07], [92.71, -27.33],
        [94.32, -27.06], [98.52, -18.86], [100, -13]]


def project(lon, lat):
    return [round((lon - ORIGIN[0]) * METERS_PER_DEGREE * math.cos(math.radians(ORIGIN[1])), 2),
            round((ORIGIN[1] - lat) * METERS_PER_DEGREE, 2)]


def tags(element):
    return {tag.attrib['k']: tag.attrib['v'] for tag in element.findall('tag')}


def metres(value):
    match = re.fullmatch(r'\s*(\d+(?:[.,]\d+)?)\s*(?:m)?\s*', value or '')
    return float(match[1].replace(',', '.')) if match else 0


def group_lines(segments):
    """Join sequences with shared endpoint IDs. Preserve the first way's direction."""
    pending = [list(points) for points in segments if len(points) >= 2]
    groups = []
    while pending:
        sequence = pending.pop(0)
        changed = True
        while changed and sequence[0] != sequence[-1]:
            changed = False
            for i, part in enumerate(pending):
                if sequence[-1] == part[0]:
                    sequence += part[1:]
                elif sequence[0] == part[-1]:
                    sequence = part[:-1] + sequence
                elif sequence[-1] == part[-1]:
                    sequence += part[-2::-1]
                elif sequence[0] == part[0]:
                    sequence = part[:0:-1] + sequence
                else:
                    continue
                pending.pop(i)
                changed = True
                break
        groups.append(sequence)
    return groups


def inside(point, polygon):
    px, pz = point
    parity = False
    for (x1, z1), (x2, z2) in zip(polygon, polygon[1:] + polygon[:1]):
        if (z1 > pz) != (z2 > pz) and px < (x2 - x1) * (pz - z1) / (z2 - z1) + x1:
            parity = not parity
    return parity


def build_map(xml_file):
    root = ET.parse(xml_file).getroot()
    bounds = {k: float(v) for k, v in root.find('bounds').attrib.items()}
    top_left = project(bounds['minlon'], bounds['maxlat'])
    bottom_right = project(bounds['maxlon'], bounds['minlat'])
    points_by_id = {node.attrib['id']: project(float(node.attrib['lon']), float(node.attrib['lat']))
                    for node in root.iter('node')}
    ways = {way.attrib['id']: ([nd.attrib['ref'] for nd in way.findall('nd')], tags(way))
            for way in root.iter('way')}
    buildings, parts, areas, roads, coast_candidates = [], [], [], [], []

    def node_points(refs):
        return [points_by_id[ref] for ref in refs if ref in points_by_id]

    def polygon_points(refs):
        if len(refs) < 4 or refs[0] != refs[-1] or any(ref not in points_by_id for ref in refs):
            return []
        coordinates = node_points(refs[:-1])
        coordinates = [point for point, _ in itertools.groupby(coordinates)]
        return coordinates if len({tuple(point) for point in coordinates}) >= 3 else []

    def area_kind(properties):
        if properties.get('highway') in ('pedestrian', 'footway', 'living_street'):
            return 'pedestrian'
        if properties.get('leisure') in ('garden', 'park', 'playground'):
            return properties['leisure']
        if properties.get('landuse') in ('grass', 'meadow', 'forest'):
            return properties['landuse']
        if properties.get('natural') in ('grassland', 'scrub', 'wood'):
            return properties['natural']
        return None

    def add_polygon(osm_id, coordinates, properties, *, holes=(), is_part=False):
        name = properties.get('name', '')
        if (is_part or properties.get('building', 'no') != 'no') and coordinates:
            levels = metres(properties.get('building:levels'))
            explicit = metres(properties.get('height'))
            height = explicit or round(levels * 3.2, 2)
            destination = parts if is_part else buildings
            item = dict(id=osm_id, points=coordinates, height=height,
                        minHeight=metres(properties.get('min_height')) or metres(properties.get('building:min_level')) * 3.2,
                        kind=properties.get('building:part' if is_part else 'building', 'yes'), name=name)
            if height:
                item['heightSource'] = 'height' if explicit else 'building:levels'
            if levels:
                item['levels'] = levels
            item.update({key: properties[key] for key in BUILDING_FIELDS if key in properties})
            if holes:
                item['holes'] = holes
            destination.append(item)
        elif coordinates and (kind := area_kind(properties)):
            item = dict(id=osm_id, points=coordinates, kind=kind, name=name)
            if holes:
                item['holes'] = holes
            if 'surface' in properties:
                item['surface'] = properties['surface']
            areas.append(item)

    parent_outers = set()
    for relation in root.iter('relation'):
        properties = tags(relation)
        if properties.get('type') != 'multipolygon' or not ('building' in properties or area_kind(properties)):
            continue
        outer_members, inner_members = [], []
        for member in relation.findall('member'):
            ref, role = member.attrib['ref'], member.attrib['role']
            if member.attrib['type'] != 'way' or ref not in ways:
                continue
            if role in ('outer', ''):
                outer_members.append(ref)
            elif role == 'inner':
                inner_members.append(ref)
        inner = [ring for refs in group_lines(ways[ref][0] for ref in inner_members)
                 if (ring := polygon_points(refs))]
        outer = [ring for refs in group_lines(ways[ref][0] for ref in outer_members)
                 if (ring := polygon_points(refs))]
        for index, ring in enumerate(outer):
            osm_id = f"relation/{relation.attrib['id']}" + (f'/{index}' if index else '')
            add_polygon(osm_id, ring, properties, holes=[hole for hole in inner if inside(hole[0], ring)])
        if outer:
            parent_outers.update(outer_members)

    for ref, (nodes, properties) in ways.items():
        osm_id = f'way/{ref}'
        if properties.get('natural') == 'coastline':
            coast_candidates.append(nodes)
        if ref not in parent_outers:
            if 'building' in properties or (properties.get('area') == 'yes' and area_kind(properties)) or (
                    properties.get('leisure') in ('park', 'garden') or properties.get('landuse') in ('grass', 'forest')):
                add_polygon(osm_id, polygon_points(nodes), properties)
            elif properties.get('building:part', 'no') != 'no':
                add_polygon(osm_id, polygon_points(nodes), properties, is_part=True)
        highway = properties.get('highway')
        if highway in DEFAULT_WIDTHS and properties.get('area') != 'yes':
            coordinates = node_points(nodes)
            if len(coordinates) >= 2:
                width = metres(properties.get('width')) or metres(properties.get('est_width')) or DEFAULT_WIDTHS[highway]
                road = dict(id=osm_id, kind=highway, name=properties.get('name', ''), points=coordinates, width=width)
                road.update({key: properties[key] for key in ROAD_FIELDS if key in properties})
                roads.append(road)

    coast_segments = group_lines(coast_candidates)
    coast = max((node_points(segment) for segment in coast_segments), key=len)
    if coast[0][0] > coast[-1][0]:
        coast.reverse()
    trees = [points_by_id[node.attrib['id']] for node in root.iter('node') if tags(node).get('natural') == 'tree']
    metadata = dict(source=SOURCE, attribution='© OpenStreetMap contributors',
                    license='https://opendatacommons.org/licenses/odbl/1-0/',
                    copyright='https://www.openstreetmap.org/copyright',
                    origin=dict(lon=ORIGIN[0], lat=ORIGIN[1]), geographicBounds=bounds,
                    bounds=dict(minX=top_left[0], maxX=bottom_right[0], minZ=top_left[1], maxZ=bottom_right[1]))
    landmarks = dict(start=WALK[0], goal=WALK[-1], route=WALK,
                     bigo=[-161, 28], palazzoSanGiorgio=[6, 3], sanPietro=[99, 15],
                     stops=[{'name': name, 'position': xy} for name, xy in zip(
                         ('Calata Falcone e Borsellino', 'Piazza Caricamento', 'Via al Ponte Reale', 'Piazza Banchi'),
                         (WALK[0], WALK[1], WALK[2], WALK[-1]))])
    return dict(buildings=buildings, parts=parts, roads=roads, areas=areas, coast=coast,
                trees=trees, landmarks=landmarks, metadata=metadata)


def verify(map_):
    if len(map_['buildings']) < 300 or len(map_['roads']) < 300 or len(map_['coast']) < 100:
        raise ValueError('Incompleteness in the downloaded extract')
    landmark_areas = {area['name']: area for area in map_['areas']}
    for name, point in (('Calata Falcone e Borsellino', WALK[0]), ('Piazza Banchi', WALK[-1])):
        area = landmark_areas[name]
        if not inside(point, area['points']) or any(inside(point, hole) for hole in area.get('holes', [])):
            raise ValueError(f'Route point outside its mapped pedestrian area: {name}')
    for start, stop in zip(WALK, WALK[1:]):
        steps = math.ceil(math.dist(start, stop) * 4)
        for step in range(steps + 1):
            point = [a + (b - a) * step / steps for a, b in zip(start, stop)]
            for building in map_['buildings']:
                ring = building['points']
                if building['minHeight'] < 1.8 and inside(point, ring) and not any(
                        inside(point, hole) for hole in building.get('holes', [])):
                    raise ValueError(f'Route {point} enters {building["id"]} {building["name"]}')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('osm_xml', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    map_ = build_map(args.osm_xml)
    verify(map_)
    args.output.write_text('// OpenStreetMap contributors (ODbL). See DATA.md.\nexport const map = ' +
                           json.dumps(map_, ensure_ascii=False, separators=(',', ':')) + ';\n', encoding='utf-8')
    print(', '.join(f'{len(map_[kind])} {kind}' for kind in ('buildings', 'parts', 'roads', 'areas', 'coast', 'trees')))


if __name__ == '__main__':
    main()
