import React, { useEffect, useEffectEvent } from 'react'
import { useMap } from "react-leaflet";
import L from 'leaflet';
import GpsFixedIcon from '@mui/icons-material/GpsFixed';
import { renderToString } from 'react-dom/server';

export const LocationButton = ({ lat, lon }: { lat: number, lon: number }) => {
	const map = useMap();
	const recenter = useEffectEvent((latlng: L.LatLng) => {
		map.fitBounds(L.latLngBounds([lat, lon], latlng));
		map.flyTo(latlng, map.getZoom());
	});

	useEffect(() => {
		const gpsIcon = renderToString(<GpsFixedIcon style={{ width: '100%', height: '100%', fill: "currentcolor" }} />);
		const control = L.easyButton(gpsIcon, startTracking).addTo(map);
		const handlers = { locationfound: onLocationFound, locationerror: stopTracking };
		let tracking = false;
		let marker: L.Marker | undefined;

		function setActive(active: boolean) {
			tracking = active;
			control.button.toggleAttribute("disabled", active);
			control.button.classList.toggle("active", active);
		}

		function startTracking() {
			if (tracking) { return; }
			setActive(true);
			map.on(handlers);
			map.locate({ enableHighAccuracy: true, watch: true });
		}

		function onLocationFound({ latlng }: L.LocationEvent) {
			if (marker) {
				marker.setLatLng(latlng);
				return;
			}

			recenter(latlng);
			marker = L.marker(latlng, {
				icon: L.divIcon({
					className: "customMarker geoLocation end none",
					iconSize: L.point(17, 17),
					popupAnchor: [0, -15],
				}),
			}).bindPopup("Your are here :)").addTo(map);
		}

		function stopTracking() {
			if (!tracking) { return; }
			map.off(handlers);
			map.stopLocate();
			marker?.remove();
			marker = undefined;
			setActive(false);
		}

		return () => {
			stopTracking();
			control.remove();
		};
	}, [map]);

	return null;
};
