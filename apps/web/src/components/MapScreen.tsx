'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import L, { type Map as LeafletMap } from 'leaflet';
import { leafletLayer } from 'protomaps-leaflet';
import '@geoman-io/leaflet-geoman-free';
import '@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css';
import {
  Circle,
  CircleMarker,
  MapContainer,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import type {
  AreaProperties,
  Feature,
  GeoJsonGeometry,
  PlaceProperties,
  RouteProperties,
} from '@/lib/types';
import { api } from '@/lib/api';
import { bboxFromBounds, formatKm } from '@/lib/geo';
import { addPending, clearPending, readPending, type PendingWrite } from '@/lib/outbox';
import styles from './MapScreen.module.css';

const CENTER: [number, number] = [33.6844, 73.0479];
const CATEGORY_COLORS: Record<string, string> = {
  site: '#2e6b4f',
  checkpoint: '#c98f2b',
  hazard: '#a63d40',
};

type PlaceFeature = Feature<PlaceProperties & { distance_m?: number }>;
type AreaFeature = Feature<AreaProperties>;
type RouteFeature = Feature<RouteProperties>;
type NearResult = PlaceProperties & { distance_m: number; id?: number | string };

function MapBridge({ onReady }: { onReady: (map: LeafletMap) => void }) {
  const map = useMap();
  useEffect(() => {
    onReady(map);
  }, [map, onReady]);
  return null;
}

function ClickBridge({
  onClick,
}: {
  onClick: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click(event) {
      onClick(event.latlng.lat, event.latlng.lng);
    },
  });
  return null;
}

function geoJsonLayer(
  geometry: GeoJsonGeometry,
  style: L.PathOptions,
  onEach: (layer: L.Layer) => void,
) {
  const layer = L.geoJSON(
    { type: 'Feature', properties: {}, geometry } as GeoJSON.Feature,
    { style },
  );
  layer.eachLayer(onEach);
  return layer;
}

export default function MapScreen() {
  const mapRef = useRef<LeafletMap | null>(null);
  const geomanReady = useRef(false);
  const drawFinishRef = useRef<((geometry: GeoJsonGeometry) => void) | null>(null);
  const placesLayer = useRef<L.LayerGroup | null>(null);
  const areasLayer = useRef<L.LayerGroup | null>(null);
  const routesLayer = useRef<L.LayerGroup | null>(null);
  const highlightLayer = useRef<L.LayerGroup | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const [places, setPlaces] = useState<PlaceFeature[]>([]);
  const [areas, setAreas] = useState<AreaFeature[]>([]);
  const [routes, setRoutes] = useState<RouteFeature[]>([]);
  const [nearResults, setNearResults] = useState<NearResult[]>([]);
  const [highlighted, setHighlighted] = useState<PlaceFeature[]>([]);

  const [loading, setLoading] = useState({ places: false, areas: false, routes: false, search: false, save: false });
  const [errors, setErrors] = useState<Record<string, string | null>>({
    places: null,
    areas: null,
    routes: null,
    search: null,
    save: null,
  });

  const [pickingPlace, setPickingPlace] = useState(false);
  const [form, setForm] = useState({ name: '', category: 'site', notes: '', lng: 0, lat: 0 });
  const [searchPoint, setSearchPoint] = useState<[number, number] | null>(null);
  const [radius, setRadius] = useState(2000);
  const [panelOpen, setPanelOpen] = useState(true);
  const [activeOverlays, setActiveOverlays] = useState({ places: true, areas: true, routes: true });
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState<PendingWrite[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const setError = (key: string, error: unknown) => {
    const message = error instanceof Error ? error.message : 'Something went wrong';
    setErrors((prev) => ({ ...prev, [key]: message }));
  };

  const loadPlaces = useCallback(async (bbox?: string) => {
    const map = mapRef.current;
    const query = bbox ?? (map ? bboxFromBounds(map.getBounds()) : undefined);
    setLoading((prev) => ({ ...prev, places: true }));
    setErrors((prev) => ({ ...prev, places: null }));
    try {
      const data = await api.places(query ? { bbox: query } : undefined);
      setPlaces(data.features);
    } catch (error) {
      setError('places', error);
    } finally {
      setLoading((prev) => ({ ...prev, places: false }));
    }
  }, []);

  const loadAreas = useCallback(async () => {
    setLoading((prev) => ({ ...prev, areas: true }));
    setErrors((prev) => ({ ...prev, areas: null }));
    try {
      const data = await api.areas();
      setAreas(data.features);
    } catch (error) {
      setError('areas', error);
    } finally {
      setLoading((prev) => ({ ...prev, areas: false }));
    }
  }, []);

  const loadRoutes = useCallback(async () => {
    setLoading((prev) => ({ ...prev, routes: true }));
    setErrors((prev) => ({ ...prev, routes: null }));
    try {
      const data = await api.routes();
      setRoutes(data.features);
    } catch (error) {
      setError('routes', error);
    } finally {
      setLoading((prev) => ({ ...prev, routes: false }));
    }
  }, []);

  const refreshAll = useCallback(() => {
    void loadPlaces();
    void loadAreas();
    void loadRoutes();
  }, [loadPlaces, loadAreas, loadRoutes]);

  useEffect(() => {
    setOnline(navigator.onLine);
    setPending(readPending());
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type !== 'OUTBOX_SYNCED') return;
      clearPending();
      setPending([]);
      setToast('Queued changes synced');
      refreshAll();
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [refreshAll]);

  useEffect(() => {
    if (!online || pending.length === 0 || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.controller?.postMessage({ type: 'FLUSH_OUTBOX' });
  }, [online, pending.length]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!mapReady) return;
    const map = mapRef.current;
    if (!map) return;

    const groups = {
      places: L.layerGroup().addTo(map),
      areas: L.layerGroup().addTo(map),
      routes: L.layerGroup().addTo(map),
      highlight: L.layerGroup().addTo(map),
    };
    placesLayer.current = groups.places;
    areasLayer.current = groups.areas;
    routesLayer.current = groups.routes;
    highlightLayer.current = groups.highlight;

    const offlineLayer = leafletLayer({
      url: '/tiles/islamabad.pmtiles',
      flavor: 'light',
      bounds: [
        [33.5, 72.85],
        [33.8, 73.25],
      ],
      maxDataZoom: 15,
      attribution:
        '&copy; <a href="https://protomaps.com">Protomaps</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }) as unknown as L.Layer;
    const onlineLayer = L.tileLayer(
      'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      },
    );
    offlineLayer.addTo(map);

    const layerControl = L.control.layers(
      {
        'Offline map (PMTiles)': offlineLayer,
        'OpenStreetMap (online)': onlineLayer,
      },
      {
        Places: groups.places,
        Areas: groups.areas,
        Routes: groups.routes,
      },
      { collapsed: false, position: 'topright' },
    ).addTo(map);

    const zoomControl = L.control.zoom({ position: 'topright' }).addTo(map);

    groups.places.on('add remove', () => {
      setActiveOverlays((prev) => ({ ...prev, places: map.hasLayer(groups.places) }));
    });
    groups.areas.on('add remove', () => {
      setActiveOverlays((prev) => ({ ...prev, areas: map.hasLayer(groups.areas) }));
    });
    groups.routes.on('add remove', () => {
      setActiveOverlays((prev) => ({ ...prev, routes: map.hasLayer(groups.routes) }));
    });

    refreshAll();

    let timer: ReturnType<typeof setTimeout> | undefined;
    const onMoveEnd = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void loadPlaces(bboxFromBounds(map.getBounds())), 300);
    };
    map.on('moveend', onMoveEnd);

    map.pm.addControls({
      position: 'topright',
      drawMarker: false,
      drawCircleMarker: false,
      drawCircle: false,
      drawRectangle: false,
      drawText: false,
      editMode: false,
      dragMode: false,
      cutMode: false,
      rotateMode: false,
      scaleMode: false,
      snapMode: false,
      removalMode: false,
    });
    geomanReady.current = true;

    return () => {
      if (timer) clearTimeout(timer);
      map.off('moveend', onMoveEnd);
      map.pm.removeControls();
      map.removeControl(layerControl);
      map.removeControl(zoomControl);
      offlineLayer.remove();
      onlineLayer.remove();
      groups.places.remove();
      groups.areas.remove();
      groups.routes.remove();
      groups.highlight.remove();
    };
  }, [mapReady, refreshAll, loadPlaces]);

  useEffect(() => {
    const layer = placesLayer.current;
    if (!layer) return;
    layer.clearLayers();
    for (const feature of places) {
      const [lng, lat] = feature.geometry.coordinates as [number, number];
      const color = CATEGORY_COLORS[feature.properties.category] ?? '#2e6b4f';
      L.circleMarker([lat, lng], {
        radius: 8,
        color: '#fff',
        weight: 2,
        fillColor: color,
        fillOpacity: 1,
      })
        .bindPopup(
          `<p class="${styles.popupTitle}">${feature.properties.name}</p><p class="${styles.popupMeta}">${feature.properties.category}${feature.properties.notes ? ` · ${feature.properties.notes}` : ''}</p>`,
        )
        .addTo(layer);
    }
  }, [places]);

  useEffect(() => {
    const layer = areasLayer.current;
    if (!layer) return;
    layer.clearLayers();
    for (const feature of areas) {
      geoJsonLayer(
        feature.geometry,
        { color: '#2e6b4f', weight: 2, fillOpacity: 0.12 },
        (child) => {
          const path = child as L.Path;
          path.bindPopup(() => {
            const node = document.createElement('div');
            const title = document.createElement('p');
            title.className = styles.popupTitle;
            title.textContent = feature.properties.name;
            const meta = document.createElement('p');
            meta.className = styles.popupMeta;
            meta.textContent = `${(feature.properties.area_m2 / 1_000_000).toFixed(3)} km²`;
            const button = document.createElement('button');
            button.className = styles.popupButton;
            button.textContent = 'Places inside';
            button.addEventListener('click', () => void showPlacesInside(feature));
            node.append(title, meta, button);
            return node;
          });
        },
      ).addTo(layer);
    }
  }, [areas]);

  useEffect(() => {
    const layer = routesLayer.current;
    if (!layer) return;
    layer.clearLayers();
    for (const feature of routes) {
      geoJsonLayer(feature.geometry, { color: '#c98f2b', weight: 4 }, (child) => {
        (child as L.Path).bindPopup(
          `<p class="${styles.popupTitle}">${feature.properties.name}</p><p class="${styles.popupMeta}">${formatKm(feature.properties.length_m)}</p>`,
        );
      }).addTo(layer);
    }
  }, [routes]);

  useEffect(() => {
    const layer = highlightLayer.current;
    if (!layer) return;
    layer.clearLayers();
    if (highlighted.length === 0) return;
    const bounds: [number, number][] = [];
    for (const feature of highlighted) {
      const [lng, lat] = feature.geometry.coordinates as [number, number];
      bounds.push([lat, lng]);
      L.circleMarker([lat, lng], {
        radius: 11,
        color: '#7c3aed',
        weight: 3,
        fillColor: '#7c3aed',
        fillOpacity: 0.4,
      })
        .bindPopup(`<p class="${styles.popupTitle}">${feature.properties.name}</p>`)
        .addTo(layer);
    }
    mapRef.current?.fitBounds(L.latLngBounds(bounds), { padding: [60, 60] });
  }, [highlighted]);

  const showPlacesInside = async (feature: AreaFeature) => {
    setErrors((prev) => ({ ...prev, search: null }));
    setHighlighted([]);
    try {
      const data = await api.areasPlaces(Number(feature.id));
      setHighlighted(data.features);
      if (data.features.length === 0) {
        setErrors((prev) => ({ ...prev, search: 'No places inside this area' }));
      }
    } catch (error) {
      setError('search', error);
    }
  };

  const startDraw = (mode: 'Polygon' | 'LineString') => {
    const map = mapRef.current;
    if (!map) {
      setErrors((prev) => ({ ...prev, save: 'Map is not ready' }));
      return;
    }
    setErrors((prev) => ({ ...prev, save: null }));
    map.pm.enableDraw(mode === 'Polygon' ? 'Polygon' : 'Line', {
      finishOn: 'dblclick',
    });
    drawFinishRef.current = async (geometry) => {
      drawFinishRef.current = null;
      map.pm.disableDraw();
      const name = window.prompt(
        mode === 'Polygon' ? 'Name for this area' : 'Name for this route',
      );
      if (!name) return;
      setLoading((prev) => ({ ...prev, save: true }));
      try {
        if (mode === 'Polygon') {
          await api.createArea({ name, geometry });
          await loadAreas();
        } else {
          await api.createRoute({ name, geometry });
          await loadRoutes();
        }
      } catch (error) {
        if (!navigator.onLine) {
          setPending((prev) => [
            ...prev,
            addPending({
              kind: mode === 'Polygon' ? 'area' : 'route',
              name,
            }),
          ]);
        } else {
          setError('save', error);
        }
      } finally {
        setLoading((prev) => ({ ...prev, save: false }));
      }
    };
  };

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !geomanReady.current) return;
    const handler = (event: L.LeafletEvent) => {
      const layer = (event as L.LeafletEvent & {
        layer?: { toGeoJSON?: () => GeoJSON.Feature };
      }).layer;
      const geojson = layer?.toGeoJSON?.();
      if (geojson) void drawFinishRef.current?.(geojson.geometry as GeoJsonGeometry);
    };
    map.on('pm:create', handler);
    return () => {
      map.off('pm:create', handler);
    };
  }, [mapReady]);

  const handleMapClick = (lat: number, lng: number) => {
    if (pickingPlace) {
      setForm((prev) => ({ ...prev, lat, lng }));
      setPickingPlace(false);
      return;
    }
    setSearchPoint([lat, lng]);
  };

  const submitPlace = async () => {
    if (!form.name.trim() || !form.lat || !form.lng) {
      setErrors((prev) => ({ ...prev, save: 'Pick a point on the map and enter a name' }));
      return;
    }
    const payload = {
      name: form.name.trim(),
      category: form.category,
      notes: form.notes.trim() || undefined,
      lng: form.lng,
      lat: form.lat,
    };
    setLoading((prev) => ({ ...prev, save: true }));
    setErrors((prev) => ({ ...prev, save: null }));
    try {
      await api.createPlace(payload);
      setForm((prev) => ({ ...prev, name: '', notes: '' }));
      await loadPlaces();
    } catch (error) {
      if (!navigator.onLine) {
        setPending((prev) => [
          ...prev,
          addPending({ kind: 'place', name: payload.name, lng: payload.lng, lat: payload.lat }),
        ]);
        setForm((prev) => ({ ...prev, name: '', notes: '' }));
      } else {
        setError('save', error);
      }
    } finally {
      setLoading((prev) => ({ ...prev, save: false }));
    }
  };

  const runSearch = async (point: [number, number]) => {
    const [lat, lng] = point;
    setLoading((prev) => ({ ...prev, search: true }));
    setErrors((prev) => ({ ...prev, search: null }));
    try {
      const data = await api.near(lat, lng, radius);
      setNearResults(
        data.features.map((feature) => ({
          id: feature.id,
          ...feature.properties,
        })),
      );
    } catch (error) {
      setError('search', error);
    } finally {
      setLoading((prev) => ({ ...prev, search: false }));
    }
  };

  const useGeolocation = () => {
    if (!navigator.geolocation) {
      setErrors((prev) => ({ ...prev, search: 'Geolocation is not available' }));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const point: [number, number] = [
          position.coords.latitude,
          position.coords.longitude,
        ];
        setSearchPoint(point);
        void runSearch(point);
      },
      () => setErrors((prev) => ({ ...prev, search: 'Geolocation permission denied' })),
    );
  };

  return (
    <div className={styles.screen}>
      <MapContainer
        className={styles.map}
        center={CENTER}
        zoom={12}
        zoomControl={false}
        scrollWheelZoom
      >
        <MapBridge
          onReady={(map) => {
            mapRef.current = map;
            setMapReady(true);
          }}
        />
        <ClickBridge onClick={handleMapClick} />
        {searchPoint && (
          <Circle
            center={searchPoint}
            radius={radius}
            pathOptions={{ color: '#7c3aed', fillOpacity: 0.06 }}
          />
        )}
        {activeOverlays.places &&
          nearResults.map((result) => {
            const feature = places.find(
              (place) => String(place.id) === String(result.id),
            );
            const coords = feature?.geometry.coordinates as [number, number] | undefined;
            if (!coords) return null;
            return (
              <CircleMarker
                key={`near-${result.id}`}
                center={[coords[1], coords[0]]}
                radius={12}
                pathOptions={{ color: '#7c3aed', weight: 3, fillOpacity: 0 }}
              />
            );
          })}
        {activeOverlays.places &&
          pending
            .filter((item) => item.kind === 'place' && item.lng !== undefined && item.lat !== undefined)
            .map((item) => (
              <CircleMarker
                key={item.id}
                center={[item.lat as number, item.lng as number]}
                radius={10}
                pathOptions={{
                  color: '#c98f2b',
                  weight: 3,
                  dashArray: '4 3',
                  fillColor: '#c98f2b',
                  fillOpacity: 0.6,
                }}
              />
            ))}
      </MapContainer>

      <aside className={`${styles.panel} ${panelOpen ? '' : styles.collapsed}`}>
        <div className={styles.panelHeader}>
          <div>
            <h1>Field Map</h1>
            <p>Islamabad · Rawalpindi field data</p>
          </div>
          <span className={`${styles.badge} ${online ? styles.online : styles.offline}`}>
            {online ? 'Online' : 'Offline'}
          </span>
          <button
            type="button"
            className={styles.collapseButton}
            onClick={() => setPanelOpen((prev) => !prev)}
          >
            {panelOpen ? 'Hide' : 'Menu'}
          </button>
        </div>
        <div className={styles.panelBody}>
          <section className={styles.section}>
            <h2>Layers</h2>
            <div className={styles.hint}>
              Toggle Places, Areas and Routes with the control on the map.
            </div>
            {loading.places && <p className={styles.hint}>Loading places…</p>}
            {errors.places && <p className={`${styles.status} ${styles.error}`}>{errors.places}</p>}
            {loading.areas && <p className={styles.hint}>Loading areas…</p>}
            {errors.areas && <p className={`${styles.status} ${styles.error}`}>{errors.areas}</p>}
            {loading.routes && <p className={styles.hint}>Loading routes…</p>}
            {errors.routes && <p className={`${styles.status} ${styles.error}`}>{errors.routes}</p>}
          </section>

          {pending.length > 0 && (
            <section className={styles.section}>
              <h2>Pending sync</h2>
              <ul className={styles.pendingList}>
                {pending.map((item) => (
                  <li key={item.id} className={styles.pendingItem}>
                    <span>{item.name}</span>
                    <span>{item.kind}</span>
                  </li>
                ))}
              </ul>
              <p className={styles.hint}>These will sync when you are back online.</p>
            </section>
          )}

          <section className={styles.section}>
            <h2>Add place</h2>
            <div className={styles.field}>
              <label htmlFor="place-name">Name</label>
              <input
                id="place-name"
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
              />
            </div>
            <div className={styles.field}>
              <label htmlFor="place-category">Category</label>
              <select
                id="place-category"
                value={form.category}
                onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}
              >
                <option value="site">Site</option>
                <option value="checkpoint">Checkpoint</option>
                <option value="hazard">Hazard</option>
              </select>
            </div>
            <div className={styles.field}>
              <label htmlFor="place-notes">Notes</label>
              <textarea
                id="place-notes"
                value={form.notes}
                onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
              />
            </div>
            <div className={styles.row}>
              <button
                type="button"
                className={`${styles.button} ${styles.secondary} ${pickingPlace ? styles.picking : ''}`}
                onClick={() => setPickingPlace((prev) => !prev)}
              >
                {pickingPlace ? 'Click the map…' : 'Pick on map'}
              </button>
              <button
                type="button"
                className={styles.button}
                disabled={loading.save}
                onClick={() => void submitPlace()}
              >
                {loading.save ? 'Saving…' : 'Save place'}
              </button>
            </div>
            {form.lat !== 0 && form.lng !== 0 && (
              <p className={styles.hint}>
                Point: {form.lat.toFixed(5)}, {form.lng.toFixed(5)}
              </p>
            )}
          </section>

          <section className={styles.section}>
            <h2>Draw</h2>
            <div className={styles.row}>
              <button type="button" className={styles.button} onClick={() => startDraw('Polygon')}>
                Draw area
              </button>
              <button type="button" className={styles.button} onClick={() => startDraw('LineString')}>
                Draw route
              </button>
            </div>
          </section>

          <section className={styles.section}>
            <h2>Search near</h2>
            <div className={styles.field}>
              <label htmlFor="radius">
                Radius: {(radius / 1000).toFixed(1)} km
              </label>
              <input
                id="radius"
                type="range"
                min={500}
                max={10000}
                step={100}
                value={radius}
                onChange={(e) => setRadius(Number(e.target.value))}
              />
            </div>
            <div className={styles.row}>
              <button
                type="button"
                className={`${styles.button} ${styles.secondary}`}
                onClick={() => setErrors((prev) => ({ ...prev, search: 'Click the map to set a search point' }))}
              >
                Pick on map
              </button>
              <button
                type="button"
                className={`${styles.button} ${styles.secondary}`}
                onClick={useGeolocation}
              >
                Use my location
              </button>
            </div>
            {searchPoint && (
              <div className={styles.row}>
                <button
                  type="button"
                  className={styles.button}
                  disabled={loading.search}
                  onClick={() => void runSearch(searchPoint)}
                >
                  {loading.search ? 'Searching…' : 'Search here'}
                </button>
              </div>
            )}
            {loading.search && <p className={styles.hint}>Searching…</p>}
            {errors.search && <p className={`${styles.status} ${styles.error}`}>{errors.search}</p>}
            {errors.save && <p className={`${styles.status} ${styles.error}`}>{errors.save}</p>}
            {nearResults.length > 0 && (
              <ul className={styles.resultList}>
                {nearResults.map((result) => (
                  <li key={result.id}>
                    <span>{result.name}</span>
                    <span>{Math.round(result.distance_m)} m</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </aside>

      {toast && <div className={styles.toast}>{toast}</div>}

      <div className={`${styles.legend} ${panelOpen ? '' : styles.legendLow}`}>
        <span className={styles.legendTitle}>Places</span>
        {Object.entries(CATEGORY_COLORS).map(([category, color]) => (
          <span key={category} className={styles.legendItem}>
            <i className={styles.legendDot} style={{ background: color }} />
            {category}
          </span>
        ))}
      </div>
    </div>
  );
}
