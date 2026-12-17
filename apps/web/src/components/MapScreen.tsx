'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import L, { type Map as LeafletMap } from 'leaflet';
import { leafletLayer } from 'protomaps-leaflet';
import '@geoman-io/leaflet-geoman-free';
import '@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css';
import 'driver.js/dist/driver.css';
import {
  Circle,
  CircleMarker,
  MapContainer,
  Marker,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import type {
  AreaProperties,
  Feature,
  GeoJsonGeometry,
  PlaceCategory,
  PlaceProperties,
  RouteProperties,
} from '@/lib/types';
import { api } from '@/lib/api';
import { bboxFromBounds, formatKm } from '@/lib/geo';
import { startTour } from '@/lib/tour';
import { addPending, clearPending, readPending, type PendingWrite } from '@/lib/outbox';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { SelectField } from './ui/SelectField';
import { SliderField } from './ui/SliderField';
import { Tabs, TabsPanel, TabsList, TabsTab } from './ui/Tabs';
import { TextField } from './ui/TextField';
import { TextareaField } from './ui/TextareaField';
import { ToastProvider, useToast } from './ui/Toast';
import styles from './MapScreen.module.css';

const TOUR_SEEN_KEY = 'fieldmap:tour-seen';
const CENTER: [number, number] = [33.6844, 73.0479];
const MAP_BOUNDS: [[number, number], [number, number]] = [
  [33.5, 72.85],
  [33.8, 73.25],
];
const CATEGORY_COLORS: Record<PlaceCategory, string> = {
  launch_site: '#2e6b4f',
  checkpoint: '#c98f2b',
  no_fly: '#a63d40',
};
const CATEGORY_LABELS: Record<PlaceCategory, string> = {
  launch_site: 'Launch site',
  checkpoint: 'Checkpoint',
  no_fly: 'No-fly hazard',
};
const CATEGORY_OPTIONS = (Object.keys(CATEGORY_LABELS) as PlaceCategory[]).map((value) => ({
  value,
  label: CATEGORY_LABELS[value],
}));

type PlaceFeature = Feature<PlaceProperties & { distance_m?: number }>;
type AreaFeature = Feature<AreaProperties>;
type RouteFeature = Feature<RouteProperties>;
type NearResult = PlaceProperties & { distance_m: number; id?: number | string; lat: number; lng: number };
type DrawMode = 'Polygon' | 'LineString';
type PickMode = 'point' | 'search' | null;
type PendingDraw = { mode: DrawMode; geometry: GeoJsonGeometry } | null;
type DeleteTarget =
  | { kind: 'point'; id: number; name: string }
  | { kind: 'zone'; id: number; name: string }
  | { kind: 'flight-path'; id: number; name: string }
  | null;

function formatFlightTime(lengthM: number): string {
  const totalSeconds = Math.round(lengthM / 10);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function categoryLabel(category: string): string {
  return CATEGORY_LABELS[category as PlaceCategory] ?? category;
}

function pointCoords(feature: PlaceFeature): [number, number] {
  const [lng, lat] = feature.geometry.coordinates as [number, number];
  return [lat, lng];
}

function MapBridge({ onReady }: { onReady: (map: LeafletMap) => void }) {
  const map = useMap();
  useEffect(() => {
    onReady(map);
  }, [map, onReady]);
  return null;
}

function ClickBridge({ onClick }: { onClick: (lat: number, lng: number) => void }) {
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

function Screen() {
  const mapRef = useRef<LeafletMap | null>(null);
  const placesLayer = useRef<L.LayerGroup | null>(null);
  const areasLayer = useRef<L.LayerGroup | null>(null);
  const routesLayer = useRef<L.LayerGroup | null>(null);
  const highlightLayer = useRef<L.LayerGroup | null>(null);
  const placeMarkers = useRef<Map<string, L.CircleMarker>>(new Map());
  const areaLayers = useRef<Map<string, L.Layer>>(new Map());
  const routeLayers = useRef<Map<string, L.Layer>>(new Map());
  const [mapReady, setMapReady] = useState(false);
  const { show } = useToast();

  const [places, setPlaces] = useState<PlaceFeature[]>([]);
  const [areas, setAreas] = useState<AreaFeature[]>([]);
  const [routes, setRoutes] = useState<RouteFeature[]>([]);
  const [routeConflicts, setRouteConflicts] = useState<Record<string, PlaceFeature[]>>({});
  const [nearResults, setNearResults] = useState<NearResult[]>([]);
  const [nearEmpty, setNearEmpty] = useState<string | null>(null);
  const [highlighted, setHighlighted] = useState<PlaceFeature[]>([]);

  const [loading, setLoading] = useState({ places: false, areas: false, routes: false, search: false, save: false });
  const [errors, setErrors] = useState<Record<string, string | null>>({
    places: null,
    areas: null,
    routes: null,
    search: null,
    plan: null,
    data: null,
  });

  const [pickMode, setPickMode] = useState<PickMode>(null);
  const [form, setForm] = useState({ name: '', category: 'launch_site' as PlaceCategory, notes: '', lng: 0, lat: 0 });
  const [searchPoint, setSearchPoint] = useState<[number, number] | null>(null);
  const [radius, setRadius] = useState(2000);
  const [panelOpen, setPanelOpen] = useState(true);
  const [activeTab, setActiveTab] = useState('plan');
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState<PendingWrite[]>([]);
  const [drawMode, setDrawMode] = useState<DrawMode | null>(null);
  const drawModeRef = useRef<DrawMode | null>(null);
  const [drawVertexCount, setDrawVertexCount] = useState(0);
  const [pendingDraw, setPendingDraw] = useState<PendingDraw>(null);
  const [drawName, setDrawName] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);
  const drawPreviewRef = useRef<L.Layer | null>(null);
  const searchIdRef = useRef(0);
  const tourRef = useRef<ReturnType<typeof startTour> | null>(null);
  const drawNameInputRef = useRef<HTMLInputElement | null>(null);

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
      const entries = await Promise.all(
        data.features.map(async (feature) => {
          if (feature.id === undefined) return [String(feature.id), []] as const;
          try {
            const conflicts = await api.conflicts(Number(feature.id));
            return [String(feature.id), conflicts.features] as const;
          } catch {
            return [String(feature.id), []] as const;
          }
        }),
      );
      setRouteConflicts(Object.fromEntries(entries));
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
  const refreshAllRef = useRef(refreshAll);
  const loadPlacesRef = useRef(loadPlaces);
  useEffect(() => {
    refreshAllRef.current = refreshAll;
    loadPlacesRef.current = loadPlaces;
  }, [refreshAll, loadPlaces]);

  useEffect(() => () => tourRef.current?.destroy(), []);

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
      show('Queued changes synced');
      refreshAll();
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [refreshAll, show]);

  useEffect(() => {
    if (!online || pending.length === 0 || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.controller?.postMessage({ type: 'FLUSH_OUTBOX' });
  }, [online, pending.length]);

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
      bounds: MAP_BOUNDS,
      maxDataZoom: 15,
      maxNativeZoom: 15,
      maxZoom: 18,
      minZoom: 10,
      keepBuffer: 4,
      attribution:
        '&copy; <a href="https://protomaps.com">Protomaps</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    } as L.GridLayerOptions & { url: string; flavor: string; maxDataZoom: number }) as unknown as L.Layer;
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
        Points: groups.places,
        'Survey zones': groups.areas,
        'Flight paths': groups.routes,
      },
      { collapsed: false, position: 'topright' },
    ).addTo(map);

    const zoomControl = L.control.zoom({ position: 'topright' }).addTo(map);
    refreshAllRef.current();

    let timer: ReturnType<typeof setTimeout> | undefined;
    const onMoveEnd = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void loadPlacesRef.current(bboxFromBounds(map.getBounds())), 300);
    };
    map.on('moveend', onMoveEnd);

    return () => {
      if (timer) clearTimeout(timer);
      map.off('moveend', onMoveEnd);
      map.removeControl(layerControl);
      map.removeControl(zoomControl);
      offlineLayer.remove();
      onlineLayer.remove();
      groups.places.remove();
      groups.areas.remove();
      groups.routes.remove();
      groups.highlight.remove();
    };
  }, [mapReady]);

  useEffect(() => {
    const layer = placesLayer.current;
    if (!layer) return;
    layer.clearLayers();
    placeMarkers.current.clear();
    for (const feature of places) {
      const [lng, lat] = feature.geometry.coordinates as [number, number];
      const color = CATEGORY_COLORS[feature.properties.category] ?? '#2e6b4f';
      const marker = L.circleMarker([lat, lng], {
        radius: 8,
        color: '#fff',
        weight: 2,
        fillColor: color,
        fillOpacity: 1,
      }).bindPopup(
        `<p class="${styles.popupTitle}">${feature.properties.name}</p><p class="${styles.popupMeta}">${categoryLabel(feature.properties.category)}${feature.properties.notes ? ` · ${feature.properties.notes}` : ''}</p>`,
      );
      marker.addTo(layer);
      placeMarkers.current.set(String(feature.id), marker);
    }
  }, [places]);

  useEffect(() => {
    const layer = areasLayer.current;
    if (!layer) return;
    layer.clearLayers();
    areaLayers.current.clear();
    for (const feature of areas) {
      const geoLayer = geoJsonLayer(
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
            button.type = 'button';
            button.textContent = 'Points inside';
            button.addEventListener('click', () => void showPlacesInside(feature));
            node.append(title, meta, button);
            return node;
          });
        },
      ).addTo(layer);
      areaLayers.current.set(String(feature.id), geoLayer);
    }
  }, [areas]);

  useEffect(() => {
    const layer = routesLayer.current;
    if (!layer) return;
    layer.clearLayers();
    routeLayers.current.clear();
    for (const feature of routes) {
      const geoLayer = geoJsonLayer(feature.geometry, { color: '#c98f2b', weight: 4 }, (child) => {
        (child as L.Path).bindPopup(() => {
          const conflicts = routeConflicts[String(feature.id)] ?? [];
          const node = document.createElement('div');
          const title = document.createElement('p');
          title.className = styles.popupTitle;
          title.textContent = feature.properties.name;
          const meta = document.createElement('p');
          meta.className = styles.popupMeta;
          meta.textContent = `${formatKm(feature.properties.length_m)} · ${formatFlightTime(feature.properties.length_m)} at 10 m/s`;
          node.append(title, meta);
          if (conflicts.length > 0) {
            const badge = document.createElement('p');
            badge.className = styles.conflictBadge;
            badge.textContent = `Warning: within 300 m of ${conflicts.length} no-fly point${conflicts.length === 1 ? '' : 's'}`;
            node.append(badge);
          }
          return node;
        });
      }).addTo(layer);
      routeLayers.current.set(String(feature.id), geoLayer);
    }
  }, [routes, routeConflicts]);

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

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const handler = (event: L.LeafletEvent) => {
      const layer = (event as L.LeafletEvent & { layer?: L.Layer & { toGeoJSON?: () => GeoJSON.Feature; setStyle?: (s: L.PathOptions) => void } }).layer;
      const geojson = layer?.toGeoJSON?.();
      if (!geojson || !drawMode || !layer) return;
      map.pm.disableDraw();
      if (drawPreviewRef.current) {
        map.removeLayer(drawPreviewRef.current);
        drawPreviewRef.current = null;
      }
      layer.setStyle?.({ color: '#2e6b4f', weight: 3, dashArray: '8 6', fillOpacity: 0.08 });
      drawPreviewRef.current = layer;
      setPendingDraw({ mode: drawMode, geometry: geojson.geometry as GeoJsonGeometry });
      drawModeRef.current = null;
      setDrawMode(null);
      setDrawVertexCount(0);
    };
    map.on('pm:create', handler);
    return () => {
      map.off('pm:create', handler);
    };
  }, [mapReady, drawMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const onDrawStart = (event: L.LeafletEvent) => {
      if (!drawModeRef.current) return;
      setDrawVertexCount(0);
      const working = (event as L.LeafletEvent & { workingLayer?: L.Layer }).workingLayer as
        | (L.Layer & { on?: (n: string, fn: () => void) => void; off?: (n: string, fn: () => void) => void })
        | undefined;
      if (!working?.on) return;
      const onAdded = () => setDrawVertexCount((n) => n + 1);
      const onRemoved = () => setDrawVertexCount((n) => Math.max(0, n - 1));
      working.on('pm:vertexadded', onAdded);
      working.on('pm:vertexremoved', onRemoved);
      const cleanup = () => {
        working.off?.('pm:vertexadded', onAdded);
        working.off?.('pm:vertexremoved', onRemoved);
        map.off('pm:drawend', cleanup);
        map.off('pm:create', cleanup);
      };
      map.on('pm:drawend', cleanup);
      map.on('pm:create', cleanup);
    };
    map.on('pm:drawstart', onDrawStart);
    return () => {
      map.off('pm:drawstart', onDrawStart);
    };
  }, [mapReady]);

  useEffect(() => {
    if (!pickMode && !drawMode) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (drawMode) {
        cancelDraw();
        return;
      }
      setPickMode(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pickMode, drawMode]);

  useEffect(() => {
    if (!pendingDraw) return;
    const input = document.querySelector<HTMLInputElement>('[data-draw-name-wrap="true"] input');
    if (input) {
      input.focus();
      input.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [pendingDraw]);

  const showPlacesInside = async (feature: AreaFeature) => {
    setErrors((prev) => ({ ...prev, search: null }));
    setHighlighted([]);
    try {
      const data = await api.areasPlaces(Number(feature.id));
      setHighlighted(data.features);
      if (data.features.length === 0) {
        setErrors((prev) => ({ ...prev, search: 'No points inside this survey zone' }));
      }
    } catch (error) {
      setError('search', error);
    }
  };

  const clearDrawPreview = () => {
    const map = mapRef.current;
    if (map && drawPreviewRef.current) {
      map.removeLayer(drawPreviewRef.current);
      drawPreviewRef.current = null;
    }
  };

  const startPick = (mode: Exclude<PickMode, null>) => {
    cancelDraw();
    clearDrawPreview();
    setPendingDraw(null);
    setDrawName('');
    setPickMode((current) => (current === mode ? null : mode));
  };

  const startDraw = (mode: DrawMode) => {
    const map = mapRef.current;
    if (!map) return;
    setErrors((prev) => ({ ...prev, plan: null }));
    setPickMode(null);
    clearDrawPreview();
    setPendingDraw(null);
    setDrawName('');
    setDrawVertexCount(0);
    if (map.pm.globalDrawModeEnabled()) {
      map.pm.disableDraw();
    }
    drawModeRef.current = mode;
    setDrawMode(mode);
    map.pm.enableDraw(mode === 'Polygon' ? 'Polygon' : 'Line');
  };

  const cancelDraw = () => {
    const map = mapRef.current;
    if (map?.pm.globalDrawModeEnabled()) {
      map.pm.disableDraw();
    }
    drawModeRef.current = null;
    setDrawMode(null);
    setDrawVertexCount(0);
  };

  const finishDraw = () => {
    const map = mapRef.current as (LeafletMap & { pm?: { Draw?: Record<string, { _finishShape?: () => void }> } }) | null;
    if (!map || !drawMode) return;
    const key = drawMode === 'Polygon' ? 'Polygon' : 'Line';
    const drawer = map.pm?.Draw?.[key];
    if (drawer?._finishShape) {
      drawer._finishShape();
    }
  };

  const undoDraw = () => {
    const map = mapRef.current as (LeafletMap & { pm?: { Draw?: Record<string, { _removeLastVertex?: () => void }> } }) | null;
    if (!map || !drawMode) return;
    const key = drawMode === 'Polygon' ? 'Polygon' : 'Line';
    const drawer = map.pm?.Draw?.[key];
    if (drawer?._removeLastVertex) {
      drawer._removeLastVertex();
    }
  };

  const savePendingDraw = async () => {
    if (!pendingDraw || !drawName.trim()) {
      setErrors((prev) => ({ ...prev, plan: 'Enter a name before saving' }));
      return;
    }
    setLoading((prev) => ({ ...prev, save: true }));
    setErrors((prev) => ({ ...prev, plan: null }));
    try {
      if (pendingDraw.mode === 'Polygon') {
        await api.createArea({ name: drawName.trim(), geometry: pendingDraw.geometry });
        await loadAreas();
      } else {
        await api.createRoute({ name: drawName.trim(), geometry: pendingDraw.geometry });
        await loadRoutes();
      }
      clearDrawPreview();
      setPendingDraw(null);
      setDrawName('');
      setActiveTab('data');
    } catch (error) {
      if (!navigator.onLine) {
        setPending((prev) => [
          ...prev,
          addPending({ kind: pendingDraw.mode === 'Polygon' ? 'area' : 'route', name: drawName.trim() }),
        ]);
        clearDrawPreview();
        setPendingDraw(null);
        setDrawName('');
      } else {
        setError('plan', error);
      }
    } finally {
      setLoading((prev) => ({ ...prev, save: false }));
    }
  };

  const handleMapClick = (lat: number, lng: number) => {
    if (drawMode) return;
    if (pickMode === 'point') {
      setForm((prev) => ({ ...prev, lat, lng }));
      setErrors((prev) => ({ ...prev, plan: null }));
      setPickMode(null);
      return;
    }
    if (pickMode === 'search') {
      setSearchPoint([lat, lng]);
      setPickMode(null);
      void runSearch([lat, lng]);
    }
  };

  const submitPlace = async () => {
    if (!form.name.trim() || !form.lat || !form.lng) {
      setErrors((prev) => ({ ...prev, plan: 'Pick a point on the map and enter a name' }));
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
    setErrors((prev) => ({ ...prev, plan: null }));
    try {
      await api.createPlace(payload);
      setForm((prev) => ({ ...prev, name: '', notes: '' }));
      await loadPlaces();
      setActiveTab('data');
    } catch (error) {
      if (!navigator.onLine) {
        setPending((prev) => [
          ...prev,
          addPending({ kind: 'place', name: payload.name, lng: payload.lng, lat: payload.lat }),
        ]);
        setForm((prev) => ({ ...prev, name: '', notes: '' }));
      } else {
        setError('plan', error);
      }
    } finally {
      setLoading((prev) => ({ ...prev, save: false }));
    }
  };

  const runSearch = async (point: [number, number]) => {
    const [lat, lng] = point;
    setLoading((prev) => ({ ...prev, search: true }));
    const searchId = ++searchIdRef.current;
    setErrors((prev) => ({ ...prev, search: null }));
    const insideMap = L.latLngBounds(MAP_BOUNDS).contains(point);
    if (insideMap) mapRef.current?.fitBounds(L.latLng(point).toBounds(radius * 2), { padding: [20, 20] });
    try {
      const data = await api.near(lat, lng, radius);
      if (searchId !== searchIdRef.current) return;
      const results = data.features.map((feature) => {
        const [plng, plat] = feature.geometry.coordinates as [number, number];
        return { id: feature.id, ...feature.properties, lat: plat, lng: plng };
      });
      setNearResults(results);
      setNearEmpty(
        results.length > 0
          ? null
          : insideMap
            ? `No points within ${(radius / 1000).toFixed(1)} km. Try a larger radius or another centre.`
            : 'This location is outside the Islamabad / Rawalpindi map, and no points are nearby. Click “Pick search centre” and choose a place on the map.',
      );
    } catch (error) {
      if (searchId !== searchIdRef.current) return;
      setNearResults([]);
      setNearEmpty(null);
      setError('search', error);
    } finally {
      if (searchId === searchIdRef.current) setLoading((prev) => ({ ...prev, search: false }));
    }
  };

  useEffect(() => {
    if (!searchPoint) return;
    const timer = setTimeout(() => void runSearch(searchPoint), 300);
    return () => clearTimeout(timer);
  }, [radius]);

  const useGeolocation = () => {
    setPickMode(null);
    if (!navigator.geolocation) {
      setErrors((prev) => ({ ...prev, search: 'Geolocation is not available' }));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const point: [number, number] = [position.coords.latitude, position.coords.longitude];
        setSearchPoint(point);
        void runSearch(point);
      },
      () => setErrors((prev) => ({ ...prev, search: 'Geolocation permission denied' })),
    );
  };

  const focusPlace = (feature: PlaceFeature) => {
    const [lat, lng] = pointCoords(feature);
    mapRef.current?.flyTo([lat, lng], 15);
    const marker = placeMarkers.current.get(String(feature.id));
    marker?.openPopup();
  };

  const focusArea = (feature: AreaFeature) => {
    const layer = areaLayers.current.get(String(feature.id));
    if (!layer) return;
    const bounds = (layer as L.FeatureGroup).getBounds?.();
    if (bounds?.isValid()) {
      mapRef.current?.fitBounds(bounds, { padding: [40, 40] });
    }
    const target = (layer as L.LayerGroup).getLayers?.()[0] as L.Layer & { openPopup?: () => void } | undefined;
    target?.openPopup?.();
  };

  const focusRoute = (feature: RouteFeature) => {
    const layer = routeLayers.current.get(String(feature.id));
    if (!layer) return;
    const bounds = (layer as L.FeatureGroup).getBounds?.();
    if (bounds?.isValid()) {
      mapRef.current?.fitBounds(bounds, { padding: [40, 40] });
    }
    const target = (layer as L.LayerGroup).getLayers?.()[0] as L.Layer & { openPopup?: () => void } | undefined;
    target?.openPopup?.();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setErrors((prev) => ({ ...prev, data: null }));
    try {
      if (deleteTarget.kind === 'point') {
        await api.deletePlace(deleteTarget.id);
        await loadPlaces();
      } else if (deleteTarget.kind === 'zone') {
        await api.deleteArea(deleteTarget.id);
        await loadAreas();
      } else {
        await api.deleteRoute(deleteTarget.id);
        await loadRoutes();
      }
    } catch (error) {
      setError('data', error);
    } finally {
      setDeleteTarget(null);
    }
  };

  const openGuide = () => {
    cancelDraw();
    setPickMode(null);
    window.localStorage.setItem(TOUR_SEEN_KEY, '1');
    flushSync(() => setPanelOpen(true));
    tourRef.current = startTour((tab) => flushSync(() => changeTab(tab)));
  };

  useEffect(() => {
    if (!mapReady || window.localStorage.getItem(TOUR_SEEN_KEY)) return;
    const timer = setTimeout(openGuide, 800);
    return () => clearTimeout(timer);
  }, [mapReady]);

  const statusLine = drawMode
    ? `Drawing ${drawMode === 'Polygon' ? 'survey zone' : 'flight path'} · click to add points · Esc to cancel`
    : pickMode === 'point'
      ? 'Click the map to place the point · Esc to cancel'
      : pickMode === 'search'
        ? 'Click the map to set the search centre · Esc to cancel'
        : null;

  const changeTab = (tab: string) => {
    setActiveTab(tab);
    setErrors((prev) => ({ ...prev, plan: null, data: null, search: null }));
  };

  return (
    <div className={`${styles.screen} ${pickMode ? styles.picking : ''}`}>
      <MapContainer
        className={styles.map}
        center={CENTER}
        zoom={12}
        minZoom={10}
        maxZoom={18}
        zoomSnap={0.25}
        zoomDelta={0.5}
        wheelPxPerZoomLevel={120}
        wheelDebounceTime={25}
        zoomAnimation
        fadeAnimation
        markerZoomAnimation
        inertia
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
          <>
            <Circle
              center={searchPoint}
              radius={radius}
              pathOptions={{ color: '#7c3aed', weight: 2, dashArray: '8 6', fillOpacity: 0.06 }}
            />
            <CircleMarker
              center={searchPoint}
              radius={5}
              pathOptions={{ color: '#7c3aed', weight: 2, fillColor: '#fff', fillOpacity: 1 }}
            />
            <Marker
              position={[searchPoint[0] + radius / 111320, searchPoint[1]]}
              interactive={false}
              icon={L.divIcon({
                className: styles.radiusLabel,
                html: `<span>${(radius / 1000).toFixed(1)} km radius</span>`,
                iconSize: [90, 20],
                iconAnchor: [45, 10],
              })}
            />
          </>
        )}
      </MapContainer>

      <aside data-tour="panel" className={`${styles.panel} ${panelOpen ? '' : styles.collapsed}`}>
        <div className={styles.panelHeader}>
          <div>
            <p className={styles.eyebrow}>Field operations</p>
            <h1>Survey Planner</h1>
            <p className={styles.subtitle}>Drone survey planning · Islamabad / Rawalpindi</p>
          </div>
          <div className={styles.headerActions}>
            <span data-tour="status">
              <Badge tone={online ? 'success' : 'danger'}>{online ? 'Online' : 'Offline'}</Badge>
            </span>
            <div className={styles.panelActions} data-tour="panel-actions">
              <Button variant="secondary" className={styles.panelAction} onClick={openGuide}>Guide</Button>
              <Button
                variant="secondary"
                className={styles.panelAction}
                aria-expanded={panelOpen}
                aria-controls="planner-panel-body"
                onClick={() => setPanelOpen((prev) => !prev)}
              >
                {panelOpen ? 'Hide' : 'Show'}
              </Button>
            </div>
          </div>
        </div>

        <div id="planner-panel-body" className={styles.panelBody}>
          <Tabs value={activeTab} onValueChange={changeTab}>
            <TabsList ariaLabel="Planner sections">
              <TabsTab value="plan">Plan</TabsTab>
              <TabsTab value="data">Data</TabsTab>
              <TabsTab value="nearby">Nearby</TabsTab>
            </TabsList>

            <TabsPanel value="plan" className={styles.tabPanel}>
              {statusLine && <p className={styles.statusLine}>{statusLine}</p>}

              {pending.length > 0 && (
                <Card className={styles.pendingCard}>
                  <div className={styles.sectionHead}>
                    <h2 className={styles.sectionTitle}>Pending sync</h2>
                    <Badge tone="warning">{pending.length}</Badge>
                  </div>
                  <ul className={styles.pendingList}>
                    {pending.map((item) => (
                      <li key={item.id} className={styles.pendingItem}>
                        <span>{item.name}</span>
                        <span>{item.kind}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}

              {pendingDraw && (
                <Card className={styles.drawCard}>
                  <div className={styles.sectionHead}>
                    <h2 className={styles.sectionTitle}>{pendingDraw.mode === 'Polygon' ? 'Save survey zone' : 'Save flight path'}</h2>
                  </div>
                  <div data-draw-name-wrap="true">
                    <TextField
                      label="Name"
                      value={drawName}
                      onValueChange={(value) => {
                        setDrawName(value);
                        setErrors((prev) => ({ ...prev, plan: null }));
                      }}
                      placeholder={pendingDraw.mode === 'Polygon' ? 'North field survey zone' : 'Ridge inspection path'}
                    />
                  </div>
                  {errors.plan && pendingDraw && <p className={`${styles.status} ${styles.error}`}>{errors.plan}</p>}
                  <div className={styles.inlineActions}>
                    <Button onClick={() => void savePendingDraw()} disabled={loading.save}>{loading.save ? 'Saving…' : 'Save'}</Button>
                    <Button variant="secondary" onClick={() => { clearDrawPreview(); setPendingDraw(null); setDrawName(''); setErrors((prev) => ({ ...prev, plan: null })); }}>Cancel</Button>
                  </div>
                </Card>
              )}

              {drawMode && (
                <Card className={styles.drawCard}>
                  <div className={styles.sectionHead}>
                    <h2 className={styles.sectionTitle}>Drawing controls</h2>
                    <Badge tone="warning">Active</Badge>
                  </div>
                  <p className={styles.hint}>Points: {drawVertexCount} · Click the map to add points</p>
                  <p className={styles.hint}>
                    {drawMode === 'Polygon' ? 'Need at least 3 points' : 'Need at least 2 points'}
                  </p>
                  <div className={styles.drawControls}>
                    <Button onClick={finishDraw} disabled={drawVertexCount < (drawMode === 'Polygon' ? 3 : 2)}>Finish</Button>
                    <Button variant="secondary" onClick={undoDraw} disabled={drawVertexCount === 0}>Undo last point</Button>
                    <Button variant="ghost" onClick={cancelDraw} className={styles.drawCancel}>Cancel</Button>
                  </div>
                </Card>
              )}

              <section className={styles.section} data-tour="add-point">
                <div className={styles.sectionHead}>
                  <h2 className={styles.sectionTitle}>Add point</h2>
                </div>
                <TextField label="Name" value={form.name} onValueChange={(value) => { setForm((prev) => ({ ...prev, name: value })); setErrors((prev) => ({ ...prev, plan: null })); }} placeholder="F-9 launch point" />
                <SelectField
                  label="Category"
                  value={form.category}
                  onValueChange={(value) => { setForm((prev) => ({ ...prev, category: value as PlaceCategory })); setErrors((prev) => ({ ...prev, plan: null })); }}
                  options={CATEGORY_OPTIONS}
                />
                <TextareaField label="Notes" value={form.notes} onValueChange={(value) => { setForm((prev) => ({ ...prev, notes: value })); setErrors((prev) => ({ ...prev, plan: null })); }} placeholder="Optional notes" />
                <div className={styles.inlineActions}>
                  <Button variant={pickMode === 'point' ? 'primary' : 'secondary'} onClick={() => startPick('point')}>
                    {pickMode === 'point' ? 'Picking point…' : 'Pick point on map'}
                  </Button>
                  <Button onClick={() => void submitPlace()} disabled={loading.save}>{loading.save ? 'Saving…' : 'Save point'}</Button>
                </div>
                {form.lat !== 0 && form.lng !== 0 && (
                  <p className={styles.hint}>Point: {form.lat.toFixed(5)}, {form.lng.toFixed(5)}</p>
                )}
                {errors.plan && !pendingDraw && <p className={`${styles.status} ${styles.error}`}>{errors.plan}</p>}
              </section>

              <section className={styles.section} data-tour="draw">
                <div className={styles.sectionHead}>
                  <h2 className={styles.sectionTitle}>Draw on map</h2>
                </div>
                <div className={styles.inlineActions}>
                  <Button variant={drawMode === 'Polygon' ? 'primary' : 'secondary'} onClick={() => startDraw('Polygon')}>Draw survey zone</Button>
                  <Button variant={drawMode === 'LineString' ? 'primary' : 'secondary'} onClick={() => startDraw('LineString')}>Draw flight path</Button>
                </div>
                <p className={styles.hint}>Drawing controls appear here when active. Double-click to finish a shape.</p>
              </section>
            </TabsPanel>

            <TabsPanel value="data" className={styles.tabPanel}>
              {errors.data && <p className={`${styles.status} ${styles.error}`}>{errors.data}</p>}
              <section className={styles.section}>
                <div className={styles.sectionHead}>
                  <h2 className={styles.sectionTitle}>Points</h2>
                  <Badge tone="neutral">{places.length}</Badge>
                </div>
                {loading.places && <p className={styles.hint}>Loading points…</p>}
                {errors.places && <p className={`${styles.status} ${styles.error}`}>{errors.places}</p>}
                <ul className={styles.dataList}>
                  {places.map((feature) => (
                    <li key={String(feature.id)} className={styles.dataItem}>
                      <button type="button" className={styles.dataMain} onClick={() => focusPlace(feature)}>
                        <span className={styles.dataNameRow}>
                          <i className={styles.categoryDot} style={{ background: CATEGORY_COLORS[feature.properties.category] }} />
                          <span className={styles.dataName}>{feature.properties.name}</span>
                        </span>
                        <span className={styles.dataMeta}>{categoryLabel(feature.properties.category)}</span>
                      </button>
                      <Button
                        variant="danger"
                        className={styles.deleteButton}
                        onClick={() => setDeleteTarget({ kind: 'point', id: Number(feature.id), name: feature.properties.name })}
                      >
                        Delete
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>

              <section className={styles.section}>
                <div className={styles.sectionHead}>
                  <h2 className={styles.sectionTitle}>Survey zones</h2>
                  <Badge tone="neutral">{areas.length}</Badge>
                </div>
                {loading.areas && <p className={styles.hint}>Loading survey zones…</p>}
                {errors.areas && <p className={`${styles.status} ${styles.error}`}>{errors.areas}</p>}
                <ul className={styles.dataList}>
                  {areas.map((feature) => (
                    <li key={String(feature.id)} className={styles.dataItem}>
                      <button type="button" className={styles.dataMain} onClick={() => focusArea(feature)}>
                        <span className={styles.dataName}>{feature.properties.name}</span>
                        <span className={styles.dataMeta}>{(feature.properties.area_m2 / 1_000_000).toFixed(3)} km²</span>
                      </button>
                      <Button
                        variant="danger"
                        className={styles.deleteButton}
                        onClick={() => setDeleteTarget({ kind: 'zone', id: Number(feature.id), name: feature.properties.name })}
                      >
                        Delete
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>

              <section className={styles.section}>
                <div className={styles.sectionHead}>
                  <h2 className={styles.sectionTitle}>Flight paths</h2>
                  <Badge tone="neutral">{routes.length}</Badge>
                </div>
                {loading.routes && <p className={styles.hint}>Loading flight paths…</p>}
                {errors.routes && <p className={`${styles.status} ${styles.error}`}>{errors.routes}</p>}
                <ul className={styles.dataList}>
                  {routes.map((feature) => (
                    <li key={String(feature.id)} className={styles.dataItem}>
                      <button type="button" className={styles.dataMain} onClick={() => focusRoute(feature)}>
                        <span className={styles.dataName}>{feature.properties.name}</span>
                        <span className={styles.dataMeta}>{formatKm(feature.properties.length_m)}</span>
                      </button>
                      <Button
                        variant="danger"
                        className={styles.deleteButton}
                        onClick={() => setDeleteTarget({ kind: 'flight-path', id: Number(feature.id), name: feature.properties.name })}
                      >
                        Delete
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>
            </TabsPanel>

            <TabsPanel value="nearby" className={styles.tabPanel}>
              <section className={styles.section} data-tour="nearby">
                <div className={styles.sectionHead}>
                  <h2 className={styles.sectionTitle}>Search near</h2>
                </div>
                <SliderField
                  label="Radius"
                  value={radius}
                  min={500}
                  max={10000}
                  step={100}
                  onValueChange={setRadius}
                  formatValue={(value) => `${(value / 1000).toFixed(1)} km`}
                />
                <div className={styles.inlineActions}>
                  <Button variant={pickMode === 'search' ? 'primary' : 'secondary'} onClick={() => startPick('search')}>Pick search centre</Button>
                  <Button variant="secondary" onClick={useGeolocation}>Use my location</Button>
                </div>
                {pickMode === 'search' && statusLine && <p className={styles.statusLine}>{statusLine}</p>}
                {searchPoint && <p className={styles.hint}>Centre: {searchPoint[0].toFixed(5)}, {searchPoint[1].toFixed(5)}</p>}
                {loading.search && nearResults.length === 0 && !nearEmpty && <p className={styles.hint}>Searching…</p>}
                {errors.search && <p className={`${styles.status} ${styles.error}`}>{errors.search}</p>}
                {nearEmpty && <p className={styles.statusLine} role="status">{nearEmpty}</p>}
                {nearResults.length > 0 && (
                  <ul className={styles.resultList}>
                    {nearResults.map((result) => (
                      <li key={String(result.id)}>
                        <button
                          type="button"
                          className={styles.resultButton}
                          onClick={() => {
                            mapRef.current?.flyTo([result.lat, result.lng], 15);
                            const marker = placeMarkers.current.get(String(result.id));
                            marker?.openPopup();
                          }}
                        >
                          <span>{result.name}</span>
                          <span>{Math.round(result.distance_m)} m</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </TabsPanel>
          </Tabs>
        </div>
      </aside>

      <div className={`${styles.legend} ${panelOpen ? '' : styles.legendLow}`}>
        <span className={styles.legendTitle}>Points</span>
        {(Object.keys(CATEGORY_COLORS) as PlaceCategory[]).map((category) => (
          <span key={category} className={styles.legendItem}>
            <i className={styles.legendDot} style={{ background: CATEGORY_COLORS[category] }} />
            {CATEGORY_LABELS[category]}
          </span>
        ))}
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
        title={deleteTarget ? `Delete ${deleteTarget.kind.replace('-', ' ')}` : 'Delete item'}
        description={deleteTarget ? `Delete "${deleteTarget.name}"? This cannot be undone.` : ''}
        confirmLabel="Delete"
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}

export default function MapScreen() {
  return (
    <ToastProvider>
      <Screen />
    </ToastProvider>
  );
}
