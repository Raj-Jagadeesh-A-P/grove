import { MapContainer, TileLayer, Marker, Popup, Polyline, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import iconUrl from 'leaflet/dist/images/marker-icon.png';
import iconRetinaUrl from 'leaflet/dist/images/marker-icon-2x.png';
import shadowUrl from 'leaflet/dist/images/marker-shadow.png';

// Fix default Leaflet marker asset URLs under Vite bundling
const defaultIcon = L.icon({
  iconUrl,
  iconRetinaUrl,
  shadowUrl,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});
L.Marker.prototype.options.icon = defaultIcon;

function ClickHandler({ onPick }) {
  useMapEvents({
    click(e) {
      onPick({ lat: Number(e.latlng.lat.toFixed(6)), lng: Number(e.latlng.lng.toFixed(6)) });
    },
  });
  return null;
}

export function LocationPickerMap({ value, onChange, heightClass = 'h-72' }) {
  const center =
    value?.lat != null && value?.lng != null
      ? [Number(value.lat), Number(value.lng)]
      : [12.9716, 77.5946];

  return (
    <div className={`w-full overflow-hidden rounded-xl border border-stone-200 ${heightClass}`}>
      <MapContainer center={center} zoom={12} className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <ClickHandler onPick={onChange} />
        {value?.lat != null && value?.lng != null && (
          <Marker position={[Number(value.lat), Number(value.lng)]}>
            <Popup>Party Venue</Popup>
          </Marker>
        )}
      </MapContainer>
    </div>
  );
}

export function RouteMap({ venue, userLocation, routeGeometry, heightClass = 'h-96' }) {
  const center = venue
    ? [Number(venue.lat), Number(venue.lng)]
    : userLocation
      ? [userLocation.lat, userLocation.lng]
      : [12.9716, 77.5946];

  const polylinePoints =
    routeGeometry?.type === 'LineString' && Array.isArray(routeGeometry.coordinates)
      ? routeGeometry.coordinates.map(([lng, lat]) => [lat, lng])
      : [];

  return (
    <div className={`w-full overflow-hidden rounded-2xl border border-stone-200 shadow-sm ${heightClass}`}>
      <MapContainer center={center} zoom={13} className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {venue && (
          <Marker position={[Number(venue.lat), Number(venue.lng)]}>
            <Popup>
              <strong>{venue.venueName}</strong>
              <br />
              {venue.venueAddress}
            </Popup>
          </Marker>
        )}
        {userLocation && (
          <Marker position={[userLocation.lat, userLocation.lng]}>
            <Popup>Your Location</Popup>
          </Marker>
        )}
        {polylinePoints.length > 1 && (
          <Polyline positions={polylinePoints} pathOptions={{ color: '#d97706', weight: 5 }} />
        )}
      </MapContainer>
    </div>
  );
}
