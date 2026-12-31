import React from 'react';
import { renderToString } from 'react-dom/server';
import axios, { AxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import Start from '../pages/Start';
import { makeEntry, StatefulContext } from './testUtils';

type Read = {
	index: string | null;
	signal: AxiosRequestConfig['signal'];
	reply: (entries: Models.IEntry[]) => void;
	fail: (error: unknown) => void;
};

const originalAdapter = axios.defaults.adapter;
let reads: Read[];

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
	vi.setSystemTime(new Date(2026, 0, 15, 12));
	localStorage.setItem('jwt', 'test');
	reads = [];
	axios.defaults.adapter = config => new Promise((resolve, reject) => {
		reads.push({
			index: new URL(config.url!, location.href).searchParams.get('index'),
			signal: config.signal,
			reply: entries => resolve({ config, data: { entries }, status: 200, statusText: 'OK', headers: {} }),
			fail: reject,
		});
	});
});

afterEach(() => {
	cleanup();
	axios.defaults.adapter = originalAdapter;
	localStorage.removeItem('jwt');
	vi.useRealTimers();
});

function start() {
	return render(<StatefulContext initialLoggedIn probe><Start /></StatefulContext>);
}

function advance(ms = 55_000) {
	act(() => { vi.advanceTimersByTime(ms); });
}

async function reply(read: Read, entries: Models.IEntry[]) {
	await act(async () => read.reply(entries));
	await act(async () => { await vi.dynamicImportSettled(); });
}

const counts = () => screen.getByRole('button', { name: 'Show ignored entries on the map' });

describe('Start entry polling', () => {
	it('does not read entries during a render without a commit', () => {
		renderToString(<StatefulContext initialLoggedIn><Start /></StatefulContext>);
		expect(reads).toHaveLength(0);
	});

	it('shows yesterday once across repeated full reads, then switches to today', async () => {
		const a = makeEntry({ index: 0, address: 'A', ignore: true });
		const b = makeEntry({ index: 1, address: 'B' });
		vi.setSystemTime(new Date(2026, 0, 16, 12));
		start();
		await reply(reads[0], [a, b]);
		expect(counts()).toHaveTextContent('1(1)');
		expect(screen.getByText('B')).toBeInTheDocument();

		advance(15_000);
		fireEvent.click(counts());
		advance(40_000);
		expect(reads[1].index).toBe('0');
		await reply(reads[1], [a, b]);
		expect.soft(counts()).toHaveTextContent('1(1)');
		expect(counts()).toHaveAttribute('aria-pressed', 'true');
		expect(screen.getByText('B')).toBeInTheDocument();

		advance();
		await reply(reads[2], [makeEntry({ index: 0, address: 'C' })]);
		expect(counts()).toHaveTextContent('1(0)');
		expect(screen.getByText('C')).toBeInTheDocument();
	});

	it('refreshes the overlapping entry, then clears the list on an empty full read after local midnight', async () => {
		vi.setSystemTime(new Date(2026, 0, 15, 23, 58, 30));
		const a = makeEntry({ index: 0, address: 'A', distance: { horizontal: 1250, vertical: 0, total: 1250 } });
		const b = makeEntry({ index: 1, address: 'B' });
		start();
		await reply(reads[0], [a, b]);

		advance();
		expect(reads[1].index).toBe('1');
		await reply(reads[1], [{ ...b, ignore: true }, makeEntry({ index: 2, address: 'C' })]);
		expect(counts()).toHaveTextContent('2(1)');
		expect(screen.getByText('1.25km')).toBeInTheDocument(); // A still contributes to the total.
		expect(screen.getByText('C')).toBeInTheDocument();

		advance();
		expect.soft(reads[2].index).toBe('0');
		await reply(reads[2], []);
		expect(screen.queryByText('C')).not.toBeInTheDocument();
		expect(screen.getByText('No Data to be displayed')).toBeInTheDocument();
	});

	it('starts the 55,000 ms progress and retry window when a slow read settles', async () => {
		start();
		advance(60_000);
		expect.soft(reads).toHaveLength(1);
		await reply(reads[0], []);
		advance(54_999);
		expect.soft(reads).toHaveLength(1);
		expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
		advance(1);
		expect(reads).toHaveLength(2);
	});

	it('discards a late success after logout', async () => {
		start();
		fireEvent.click(screen.getByText('Logged In'));
		await reply(reads[0], [makeEntry({ address: 'Late entry' })]);
		expect(screen.queryByText('Late entry')).not.toBeInTheDocument();
		expect(screen.getByText('No valid login')).toBeInTheDocument();
		expect(reads[0].signal?.aborted).toBe(true);
	});

	it('cannot log out the next page with a late 401', async () => {
		const { rerender } = start();
		rerender(<StatefulContext initialLoggedIn probe>{null}</StatefulContext>);
		await act(async () => reads[0].fail({ response: { status: 401, data: { message: 'Expired' } } }));
		expect(screen.getByTestId('isLoggedIn')).toHaveTextContent('true');
		expect(reads[0].signal?.aborted).toBe(true);
	});

	it.each([
		{ error: new Error('Offline'), message: 'Offline' },
		{ error: { response: { status: 503, data: { message: 'Unavailable' } } }, message: 'Unavailable' },
	])('retries after $message, clears the error on success and stops on unmount', async ({ error, message }) => {
		const { unmount } = start();
		await act(async () => reads[0].fail(error));
		await act(async () => { await vi.dynamicImportSettled(); });
		expect(screen.getByText(message)).toBeInTheDocument();
		expect(screen.getByRole('progressbar')).toBeInTheDocument();
		advance();
		await reply(reads[1], []);
		expect(screen.queryByText(message)).not.toBeInTheDocument();
		unmount();
		advance();
		expect(reads).toHaveLength(2);
	});
});
