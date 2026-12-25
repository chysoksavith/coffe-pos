<script setup lang="ts">
import type * as Leaflet from 'leaflet';

const DEFAULT_LAT = 11.5564;
const DEFAULT_LNG = 104.9282;

const lat = defineModel<number | null>('lat', { default: null });
const lng = defineModel<number | null>('lng', { default: null });

const props = withDefaults(
  defineProps<{
    height?: string;
  }>(),
  {
    height: '320px',
  },
);

const toast = useToast();
const { t } = useI18n();

const mapEl = ref<HTMLElement | null>(null);
const locating = ref(false);

let leafletLib: typeof Leaflet | null = null;
let map: Leaflet.Map | null = null;
let marker: Leaflet.Marker | null = null;

/** Builds a clean coffee-brown map pin icon using Font Awesome (no external PNG assets). */
function createPinIcon(L: typeof Leaflet) {
  return L.divIcon({
    className: 'coffe-pos-map-pin',
    html: `<div style="display:flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:9999px;background:#6f4e37;color:#ffffff;border:3px solid #ffffff;box-shadow:0 4px 12px rgba(0,0,0,0.28);"><i class="fa-solid fa-mug-hot" style="font-size:14px;"></i></div>`,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
  });
}

/** Places or moves the draggable marker to the specified coordinates. */
function setPin(nextLat: number, nextLng: number, shouldFly = false) {
  const roundedLat = Number(nextLat.toFixed(6));
  const roundedLng = Number(nextLng.toFixed(6));
  lat.value = roundedLat;
  lng.value = roundedLng;

  if (!map || !leafletLib) return;

  if (!marker) {
    marker = leafletLib
      .marker([roundedLat, roundedLng], {
        draggable: true,
        icon: createPinIcon(leafletLib),
      })
      .addTo(map);

    marker.on('dragend', () => {
      const pos = marker?.getLatLng();
      if (pos) {
        lat.value = Number(pos.lat.toFixed(6));
        lng.value = Number(pos.lng.toFixed(6));
      }
    });
  } else {
    marker.setLatLng([roundedLat, roundedLng]);
  }

  if (shouldFly) {
    map.flyTo([roundedLat, roundedLng], Math.max(map.getZoom(), 16), {
      duration: 0.6,
    });
  }
}

/** Removes the active marker and clears lat/lng values. */
function clearPin() {
  lat.value = null;
  lng.value = null;
  if (marker && map) {
    map.removeLayer(marker);
    marker = null;
  }
}

/** Requests the browser's current GPS position and pins it on the map. */
function handleUseCurrentLocation() {
  if (!import.meta.client || !('geolocation' in navigator)) {
    toast.error(t('admin.locationUnavailable'));
    return;
  }

  locating.value = true;
  navigator.geolocation.getCurrentPosition(
    (position) => {
      setPin(position.coords.latitude, position.coords.longitude, true);
      toast.success(t('admin.locationPinned'));
      locating.value = false;
    },
    () => {
      toast.error(t('admin.locationUnavailable'));
      locating.value = false;
    },
    { enableHighAccuracy: true, timeout: 10_000 },
  );
}

onMounted(async () => {
  if (!mapEl.value) return;

  const [L] = await Promise.all([
    import('leaflet'),
    import('leaflet/dist/leaflet.css'),
  ]);
  leafletLib = L;

  const hasInitial =
    typeof lat.value === 'number' && typeof lng.value === 'number';
  const startLat = hasInitial ? lat.value! : DEFAULT_LAT;
  const startLng = hasInitial ? lng.value! : DEFAULT_LNG;

  map = L.map(mapEl.value, {
    center: [startLat, startLng],
    zoom: hasInitial ? 16 : 13,
    scrollWheelZoom: true,
  });

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
  }).addTo(map);

  if (hasInitial) {
    setPin(startLat, startLng, false);
  }

  map.on('click', (event: Leaflet.LeafletMouseEvent) => {
    setPin(event.latlng.lat, event.latlng.lng, false);
  });
});

watch(
  () => [lat.value, lng.value] as const,
  ([nextLat, nextLng]) => {
    if (!map || !leafletLib) return;
    if (typeof nextLat === 'number' && typeof nextLng === 'number') {
      if (!marker) {
        setPin(nextLat, nextLng, true);
      } else {
        const cur = marker.getLatLng();
        if (
          Math.abs(cur.lat - nextLat) > 1e-6 ||
          Math.abs(cur.lng - nextLng) > 1e-6
        ) {
          marker.setLatLng([nextLat, nextLng]);
          map.panTo([nextLat, nextLng]);
        }
      }
    } else if (marker) {
      map.removeLayer(marker);
      marker = null;
    }
  },
);

onBeforeUnmount(() => {
  if (map) {
    map.remove();
    map = null;
    marker = null;
  }
});
</script>

<template>
  <div class="flex flex-col gap-3 w-full">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <p class="text-xs text-base-content/65">
        {{ t('admin.branchLocationHint') }}
      </p>

      <div class="flex items-center gap-2">
        <UiButton
          variant="primary"
          outline
          size="xs"
          class="rounded-lg"
          icon="fa-solid fa-location-crosshairs text-xs"
          :loading="locating"
          @click="handleUseCurrentLocation"
        >
          {{ t('admin.useCurrentLocation') }}
        </UiButton>
        <UiButton
          v-if="lat !== null && lng !== null"
          variant="ghost"
          size="xs"
          class="rounded-lg text-error"
          icon="fa-solid fa-xmark text-xs"
          @click="clearPin"
        >
          {{ t('admin.clearPin') }}
        </UiButton>
      </div>
    </div>

    <!-- Leaflet Map Container -->
    <div
      ref="mapEl"
      class="w-full rounded-xl border border-base-300 overflow-hidden z-0 bg-base-200/60"
      :style="{ height: props.height }"
    />

    <!-- Coordinates Summary -->
    <div
      class="flex flex-wrap items-center gap-3 text-xs text-base-content/70"
    >
      <template v-if="lat !== null && lng !== null">
        <span class="badge badge-sm badge-ghost font-mono">
          {{ t('admin.latitude') }}: {{ lat }}
        </span>
        <span class="badge badge-sm badge-ghost font-mono">
          {{ t('admin.longitude') }}: {{ lng }}
        </span>
      </template>
      <span v-else class="text-base-content/50">
        {{ t('admin.locationNotPinned') }}
      </span>
    </div>
  </div>
</template>
