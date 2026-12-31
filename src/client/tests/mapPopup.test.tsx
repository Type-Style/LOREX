import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import Map from '../components/Map';
import { ActionContext } from '../context';
import { makeEntry, StatefulContext } from './testUtils';

const now = Date.UTC(2026, 0, 15, 12);

function point(index: number, lon: number, time: number) {
	const entry = makeEntry({ index, lat: 50, lon });
	return { ...entry, time: { ...entry.time, created: time, recieved: time } };
}

const older = point(0, 8, now - 120_000);
const fresh = point(1, 8.01, now);
const next = point(2, 8.02, now + 400);

function map(entries: Models.IEntry[] = [older, fresh]) {
	return (
		<StatefulContext initialUserInfo={{ user: 'TEST', exp: 9999999999 }}>
			<ActionContext value={[{ entries, setEntries: () => {}, showIgnored: false, setShowIgnored: () => {} }]}>
				<Map entries={entries} />
			</ActionContext>
		</StatefulContext>
	);
}

async function advance(ms: number) {
	await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
}

const popupIndex = () => new URLSearchParams(window.location.search).get('popup');

function expectPopup(index: string, coordinates: string) {
	const popups = document.querySelectorAll('.leaflet-popup-content');
	expect(popups).toHaveLength(1);
	expect.soft(popups[0]).toHaveTextContent(coordinates);
	expect(popupIndex()).toBe(index);
}

describe('map popup selection', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(now);
		// jsdom has no layout; a zero-sized map makes Leaflet discard the older marker.
		function mapSize(this: Element) { return this.classList.contains('mapContainer') ? 600 : 0; }
		vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(mapSize);
		vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(mapSize);
	});

	afterEach(() => {
		cleanup();
		vi.restoreAllMocks();
		vi.useRealTimers();
		window.history.replaceState({}, '', '/');
	});

	it('keeps the linked marker open when the last marker is fresh', async () => {
		window.history.replaceState({}, '', '/?popup=0');
		render(map());
		await advance(400);
		expectPopup('0', '50.0000 / 8.0000');
	});

	it('follows new fresh markers after opening the last marker automatically', async () => {
		const { container, rerender } = render(map());
		await advance(400);
		expectPopup('1', '50.0000 / 8.0100');

		rerender(map([older, fresh, next]));
		await advance(400);
		expect(container.querySelector('[data-entry-index="1"]')).toBeInTheDocument();
		expectPopup('2', '50.0000 / 8.0200');
	});

	it('keeps an explicit link to the last marker when a new point arrives', async () => {
		window.history.replaceState({}, '', '/?popup=1');
		const { rerender } = render(map());
		await advance(400);
		expectPopup('1', '50.0000 / 8.0100');

		rerender(map([older, fresh, next]));
		await advance(400);
		expectPopup('1', '50.0000 / 8.0100');
	});

	it('keeps a manually reopened marker when a new point arrives', async () => {
		const { container, rerender } = render(map());
		await advance(400);
		expectPopup('1', '50.0000 / 8.0100');
		fireEvent.click(container.querySelector('.leaflet-popup-close-button')!);
		expect(popupIndex()).toBeNull();
		fireEvent.click(container.querySelector('[data-entry-index="1"]')!);
		expectPopup('1', '50.0000 / 8.0100');

		rerender(map([older, fresh, next]));
		await advance(400);
		expectPopup('1', '50.0000 / 8.0100');
	});

	it('keeps the marker clicked during the opening delay', async () => {
		const { container } = render(map());
		await advance(50);
		fireEvent.click(container.querySelector('[data-entry-index="0"]')!);
		expectPopup('0', '50.0000 / 8.0000');
		await advance(400);
		expectPopup('0', '50.0000 / 8.0000');
	});

	it('stays closed after opening and closing a marker during the delay', async () => {
		const { container } = render(map());
		await advance(50);
		fireEvent.click(container.querySelector('[data-entry-index="0"]')!);
		expectPopup('0', '50.0000 / 8.0000');
		fireEvent.click(container.querySelector('.leaflet-popup-close-button')!);
		expect(popupIndex()).toBeNull();
		await advance(400);
		expect(popupIndex()).toBeNull();
		expect(document.querySelector('.leaflet-popup-content')).toBeNull();
	});

	it('drops a pending auto-open when updated entries leave no fresh marker', async () => {
		const expiring = point(1, 8.01, now - 59_950);
		const { rerender } = render(map([older, expiring]));
		await advance(100);
		// The marker stays mounted, but its 60-second freshness window has ended.
		rerender(map([expiring]));
		await advance(400);
		expect(popupIndex()).toBeNull();
		expect(document.querySelector('.leaflet-popup-content')).toBeNull();
	});

	it('opens the replacement marker after the map is cleared during the delay', async () => {
		const { container, rerender } = render(map());
		await advance(50);
		rerender(map([]));
		await advance(400);
		expect(popupIndex()).toBeNull();
		rerender(map([point(0, 8.02, Date.now())]));
		await advance(400);
		expect(container.querySelector('[data-entry-index="0"]')).toBeInTheDocument();
		expectPopup('0', '50.0000 / 8.0200');
	});
});
