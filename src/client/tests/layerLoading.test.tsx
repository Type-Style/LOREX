import React from 'react';
import { afterEach, expect, it } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '@mui/material/styles';
import axios, { AxiosError, type AxiosResponse } from 'axios';
import App from '../components/App';
import { getModeButton, makeEntry, makeFakeJwt, testTheme } from './testUtils';

const map = '/read/maptoken';
const traffic = '/read/traffictoken';
const originalAdapter = axios.defaults.adapter;

afterEach(() => {
	axios.defaults.adapter = originalAdapter;
	localStorage.clear();
	delete document.documentElement.dataset.muiColorScheme;
});

async function renderApp() {
	const requests: { path: string; succeed(): void; offline(): void; forbid(): void }[] = [];
	const jwt = (user: string) => makeFakeJwt({ user, exp: Date.now() / 1000 + 3600 });
	localStorage.setItem('jwt', jwt('FIRST'));
	const entry = makeEntry();
	entry.time.created = entry.time.recieved = Date.now() - 120_000; // Avoid auto-opening a fresh marker.

	axios.defaults.adapter = async config => {
		const path = config.url!.split('?')[0];
		const ok = (data: unknown) => ({ config, data, headers: {}, status: 200, statusText: 'OK' });
		if (path === '/read') { return ok({ entries: [entry] }); }
		if (path === '/login/csrf') { return ok('local-csrf'); }
		if (path === '/login') { return ok({ token: jwt('SECOND'), version: '1.0.0' }); }
		if (path !== map && path !== traffic) { throw new Error(`Unexpected request: ${path}`); }

		return new Promise<AxiosResponse>((resolve, reject) => {
			const forbidden = { ...ok({ status: 403, message: 'Forbidden' }), status: 403, statusText: 'Forbidden' };
			requests.push({
				path,
				succeed: () => resolve(ok({ token: path === map ? 'local-map' : 'local-traffic' })),
				offline: () => reject(new AxiosError('Offline', AxiosError.ERR_NETWORK, config)),
				forbid: () => reject(new AxiosError('Forbidden', AxiosError.ERR_BAD_REQUEST, config, undefined, forbidden)),
			});
		});
	};

	render(<ThemeProvider theme={testTheme}><App /></ThemeProvider>);
	await screen.findByText('OSM DE'); // The real layer control is ready.
	return {
		paths: () => requests.map(request => request.path).sort(),
		request: (path: string, index = 0) => requests.filter(request => request.path === path)[index],
	};
}

async function signInAgain() {
	const user = userEvent.setup();
	// Route to the real login form without remounting App.
	window.history.replaceState(window.history.state, '', '/login');
	fireEvent(window, new PopStateEvent('popstate'));
	const username = await screen.findByLabelText(/Username/);
	await user.clear(username);
	await user.type(username, 'SECOND');
	await user.type(screen.getByLabelText(/Password/), 'example');
	await user.click(screen.getByRole('button', { name: 'Login' }));
	await screen.findByText('SECOND');
	await screen.findByText('OSM DE');
}

it.each([[map, traffic], [traffic, map]])('loads both layers once when %s finishes first', async (first, second) => {
	const { paths, request } = await renderApp();
	expect(paths()).toEqual([map, traffic]);
	await act(async () => request(first).succeed());
	expect(screen.queryAllByText(/Mapbox|Traffic Flow/)).toHaveLength(0);

	await act(async () => request(second).succeed());
	expect(screen.getByText(/Mapbox/)).toBeInTheDocument();
	expect(screen.getByText('Traffic Flow')).toBeInTheDocument();
	await userEvent.setup().click(getModeButton('light'));
	expect(getModeButton('dark')).toBeInTheDocument();
	expect(paths()).toEqual([map, traffic]);
});

it('stays logged in without retrying when one layer request fails offline', async () => {
	const { paths, request } = await renderApp();
	await act(async () => request(map).offline());
	await act(async () => request(traffic).succeed());
	expect(screen.getByText('Logged In')).toBeInTheDocument();
	expect(screen.queryByText('Traffic Flow')).not.toBeInTheDocument();
	expect(paths()).toEqual([map, traffic]);
});

it('logs out on an active 403 and ignores the late result after signing back in', async () => {
	const { paths, request } = await renderApp();
	await act(async () => request(map).forbid());
	expect(screen.getByText('Logged Out')).toBeInTheDocument();
	await signInAgain();
	expect(paths()).toEqual([map, map, traffic, traffic]);

	await act(async () => {
		request(traffic).succeed();
		request(map, 1).succeed();
	});
	expect(screen.queryByText('Traffic Flow')).not.toBeInTheDocument();
	await act(async () => request(traffic, 1).succeed());
	expect(screen.getByText('Traffic Flow')).toBeInTheDocument();
});

it('ignores an old 403 when the user changes while still logged in', async () => {
	const { paths, request } = await renderApp();
	await signInAgain();
	await act(async () => request(map).forbid());
	expect(screen.queryByText('Logged Out')).not.toBeInTheDocument();
	expect(paths()).toEqual([map, map, traffic, traffic]);
});

it('keeps both layers visible when the previous login finishes last', async () => {
	const { paths, request } = await renderApp();
	await signInAgain();

	// Finish the current pair first, then let the previous pair arrive.
	for (const index of [1, 0]) {
		await act(async () => {
			request(map, index).succeed();
			request(traffic, index).succeed();
		});
		expect(screen.getByText(/Mapbox/)).toBeVisible();
		expect(screen.getByText('Traffic Flow')).toBeVisible();
		expect(paths()).toEqual([map, map, traffic, traffic]);
	}
});

it('requests a fresh pair when the previous user already had both layers', async () => {
	const { paths, request } = await renderApp();
	await act(async () => {
		request(map).succeed();
		request(traffic).succeed();
	});
	expect(screen.getByText('Traffic Flow')).toBeInTheDocument();
	await signInAgain();
	expect(paths()).toEqual([map, map, traffic, traffic]);
	expect(screen.queryByText('Traffic Flow')).not.toBeInTheDocument();
});
