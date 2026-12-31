import { useEffect } from "react";
import { useMap } from "react-leaflet";

// Used to recenter the map to new coordinates
export const MapRecenter = ({ lat, lon, zoom, fly }: { lat: number, lon: number, zoom?: number, fly: boolean }) => {
	const map = useMap();
	useEffect(() => {
		const targetZoom = zoom ?? map.getZoom();
		if (fly) {
			map.flyTo([lat, lon], targetZoom);
		} else {
			map.setView([lat, lon], targetZoom);
		}
	}, [map, lat, lon, zoom, fly]);
	return null
};
