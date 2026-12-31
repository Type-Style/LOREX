import React, { Suspense } from 'react';
import { render, screen } from '@testing-library/react';
import { MapContainer } from 'react-leaflet';
import { describe, expect, it } from 'vitest';
import { MapRecenter } from '../components/MapCenter';
import { MapHideSmallCluster } from '../components/MapHideSmallCluster';

function renderMap(child: React.ReactNode = null) {
	const ref = React.createRef<L.Map>();
	const { rerender } = render(child, {
		wrapper: ({ children }) => (
			<MapContainer ref={ref} className="mapContainer" center={[10, 20]} zoom={6}>{children}</MapContainer>
		),
	});
	return { map: ref.current!, rerender };
}

describe('MapRecenter', () => {
	it('keeps the current view while a sibling suspends the render', () => {
		const Pending = React.lazy(() => new Promise<never>(() => {}));
		const { map } = renderMap(
			<Suspense fallback={<span>Loading</span>}>
				<MapRecenter lat={45} lon={9} zoom={12} fly={false} />
				<Pending />
			</Suspense>
		);
		expect(screen.getByText('Loading')).toBeInTheDocument();
		expect(map.getCenter()).toMatchObject({ lat: 10, lng: 20 });
		expect(map.getZoom()).toBe(6);
	});

	it('applies committed coordinates and keeps the zoom unless supplied, including zero', () => {
		const { map, rerender } = renderMap(<MapRecenter lat={45} lon={9} fly />);
		expect(map.getCenter()).toMatchObject({ lat: 45, lng: 9 });
		expect(map.getZoom()).toBe(6);

		rerender(<MapRecenter lat={50} lon={9} fly />);
		expect(map.getCenter()).toMatchObject({ lat: 50, lng: 9 });
		expect(map.getZoom()).toBe(6);

		rerender(<MapRecenter lat={50} lon={9} zoom={12} fly={false} />);
		expect(map.getZoom()).toBe(12);

		rerender(<MapRecenter lat={50} lon={8} zoom={12} fly={false} />);
		expect(map.getCenter()).toMatchObject({ lat: 50, lng: 8 });

		rerender(<MapRecenter lat={50} lon={8} zoom={0} fly={false} />);
		expect(map.getCenter()).toMatchObject({ lat: 50, lng: 8 });
		expect(map.getZoom()).toBe(0);
	});
});

async function addPair(map: L.Map) {
	const cluster = document.createElement('div');
	cluster.className = 'marker-cluster';
	cluster.innerHTML = '<div><span>2</span></div>';
	const count = cluster.querySelector('span')!;
	// jsdom lacks innerText. Both text APIs should read the same plain count.
	Object.defineProperty(count, 'innerText', { get: () => count.textContent });
	map.getPanes().markerPane.append(cluster);
	await Promise.resolve(); // Let MutationObserver deliver the insertion.
	return { cluster, count };
}

describe('MapHideSmallCluster', () => {
	it('hides a pair already on the map when the helper mounts', async () => {
		const { map, rerender } = renderMap();
		const { cluster } = await addPair(map);
		rerender(<MapHideSmallCluster />);
		expect(cluster).toHaveClass('hide');
	});

	it('updates a new cluster as its count changes from two to three and back', async () => {
		const { map } = renderMap(<MapHideSmallCluster />);
		const { cluster, count } = await addPair(map);
		expect(cluster).toHaveClass('hide');

		count.textContent = '3';
		await Promise.resolve();
		expect(cluster).not.toHaveClass('hide');

		count.firstChild!.nodeValue = '2';
		await Promise.resolve();
		expect(cluster).toHaveClass('hide');
	});

	it('hides pairs only on the map that owns the helper', async () => {
		const other = renderMap();
		const { map } = renderMap(<MapHideSmallCluster />);
		const foreign = await addPair(other.map);
		const local = await addPair(map);
		expect(foreign.cluster).not.toHaveClass('hide');
		expect(local.cluster).toHaveClass('hide');
	});

	it('leaves new pairs alone after the helper unmounts from a live map', async () => {
		const { map, rerender } = renderMap(<MapHideSmallCluster />);
		rerender(null);
		const { cluster } = await addPair(map);
		expect(cluster).toBeInTheDocument();
		expect(cluster).not.toHaveClass('hide');
	});
});
