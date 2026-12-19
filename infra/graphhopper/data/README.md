# GraphHopper OSM Map Data

Download a small regional `.osm.pbf` extract from [Geofabrik](https://download.geofabrik.de/) and save it here as `map.osm.pbf`.

Example:

```bash
curl -L -o infra/graphhopper/data/map.osm.pbf \
  https://download.geofabrik.de/europe/luxembourg-latest.osm.pbf
```

Then start the stack with the `routing` profile enabled:

```bash
make up-routing
```

If `map.osm.pbf` is not present, the Hosting Parties backend automatically falls back to returning straight-line distance, estimated travel time, and an OpenStreetMap directions link.
