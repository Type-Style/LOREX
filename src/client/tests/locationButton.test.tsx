import React from 'react';
import { afterEach, expect, it } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import L from 'leaflet';
import { MapContainer } from 'react-leaflet';
import 'leaflet-easybutton/src/easy-button.js';
import { LocationButton } from '../components/LocationButton';

const original = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
afterEach(() => {
	cleanup();
	if (original) { Object.defineProperty(navigator, 'geolocation', original); }
	else { Reflect.deleteProperty(navigator, 'geolocation'); }
});

function startTracking() {
	const watches = new Map<number, PositionOptions>();
	let id = 0;
	let onPosition: PositionCallback;
	let onError: PositionErrorCallback;
	const geolocation = {
		watchPosition(success: PositionCallback, error: PositionErrorCallback, options: PositionOptions) {
			onPosition = success;
			onError = error;
			watches.set(++id, options);
			return id;
		},
		clearWatch(id: number) { watches.delete(id); },
	};
	Object.defineProperty(navigator, 'geolocation', { configurable: true, value: geolocation });
	// Retain the callback so a queued fix can still reach Leaflet after clearWatch.
	const fix = (latitude: number, longitude: number) => {
		const coords = { latitude, longitude, accuracy: 5, altitude: null, altitudeAccuracy: null, heading: null, speed: null };
		act(() => onPosition({ coords: { ...coords, toJSON: () => coords }, timestamp: 1, toJSON: () => ({ coords, timestamp: 1 }) }));
	};
	const fail = () => act(() => onError({ code: 2, message: 'Unavailable', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }));

	const ref = React.createRef<L.Map>();
	const view = (control?: React.ReactNode) => (
		<MapContainer ref={ref} center={[0, 0]} zoom={4} zoomAnimation={false}>{control}</MapContainer>
	);
	const { container, rerender } = render(view(<LocationButton lat={0} lon={0} />));
	const update = (control?: React.ReactNode) => rerender(view(control));
	const button = () => container.querySelector('button')!;
	const marker = () => container.querySelector('.geoLocation');
	const click = () => act(() => button().click());
	click();
	return { map: ref.current!, button, click, update, marker, watches, fix, fail };
}

it('keeps one active watch when clicked again after coordinates change', () => {
	const { button, click, watches, update } = startTracking();
	const active = button();
	const watch = watches.keys().next().value!;
	update(<LocationButton lat={50.01} lon={8.01} />);
	click();
	expect(watches.size).toBe(1);
	expect(watches.get(watch)?.enableHighAccuracy).toBe(true);
	expect(button()).toBe(active);
	expect(button()).toBeDisabled();
	expect(button()).toHaveClass('active');
});

it('fits the first fix with the latest coordinates', () => {
	const { map, update, fix } = startTracking();
	// jsdom has no layout. Give Leaflet a viewport so near and distant bounds yield different zooms.
	Object.defineProperties(map.getContainer(), { clientWidth: { value: 512 }, clientHeight: { value: 512 } });
	map.invalidateSize({ pan: false });
	update(<LocationButton lat={50.01} lon={8.01} />);
	fix(50, 8);
	expect(map.getZoom()).toBe(map.getBoundsZoom([[50.01, 8.01], [50, 8]]));
});

it('moves the displayed marker on later fixes without recentering again', () => {
	const { map, fix } = startTracking();
	const markers: L.Marker[] = [];
	map.on('layeradd', ({ layer }) => { if (layer instanceof L.Marker) { markers.push(layer); } });
	fix(50, 8);
	map.setView([10, 20], 6, { animate: false });
	fix(51, 9);
	expect(markers).toHaveLength(1);
	expect(markers[0].getElement()).toBeInTheDocument();
	expect(markers[0].getLatLng()).toEqual(L.latLng(51, 9));
	expect(map.getCenter()).toEqual(L.latLng(10, 20));
});

it('removes the control, marker and watch while other map listeners still receive late fixes', () => {
	const { map, update, button, marker, watches, fix } = startTracking();
	fix(50, 8);
	expect(marker()).toBeInTheDocument();
	const late: L.LatLng[] = [];
	map.on('locationfound', ({ latlng }) => late.push(latlng));
	update();
	expect(watches.size).toBe(0);
	expect(button()).toBeNull();
	expect(marker()).toBeNull();
	fix(51, 9);
	expect(late).toEqual([L.latLng(51, 9)]);
	expect(marker()).toBeNull();
});

it('releases a failed watch and allows a successful retry', () => {
	const { watches, button, click, fail, fix, marker } = startTracking();
	fail();
	expect(watches.size).toBe(0);
	expect(button()).toBeEnabled();
	expect(button()).not.toHaveClass('active');
	click();
	expect(watches.size).toBe(1);
	fix(50, 8);
	expect(marker()).toBeInTheDocument();
});

it('removes the marker on POSITION_UNAVAILABLE and ignores late fixes until retry', () => {
	const { watches, click, fail, fix, marker } = startTracking();
	fix(50, 8);
	expect(marker()).toBeInTheDocument();

	fail();
	expect(watches.size).toBe(0);
	expect(marker()).toBeNull();
	fix(51, 9);
	expect(marker()).toBeNull();

	click();
	expect(watches.size).toBe(1);
	fix(52, 10);
	expect(marker()).toBeInTheDocument();
});
