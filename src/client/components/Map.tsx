import React, { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { Context, ActionContext } from "../context";
import { LayersControl, MapContainer, TileLayer, useMapEvent } from 'react-leaflet'
import MarkerClusterGroup from "react-leaflet-markercluster";
import { MapRecenter } from "./MapCenter";
import { LocationButton } from "./LocationButton";
import { MultiColorPolyline } from "./MultiColorPolyline";
import { Marker } from "./Marker";
import { layers } from "../scripts/layers";
import "leaflet-easybutton/src/easy-button.js";
import "leaflet-easybutton/src/easy-button.css";
import 'leaflet-rotatedmarker';
import 'leaflet/dist/leaflet.css';
import 'react-leaflet-markercluster/styles'
import "../css/map.css";
import { LayerChangeHandler } from "./LayoutChangeHandler";
import { MapHideSmallCluster } from "./MapHideSmallCluster";
import { MapZoomLimit } from "./MapZoomLimit";
import { usePopup } from "../hooks/usePopup";

type MarkersByIndex = Partial<Record<number, L.Marker>>;

function isFresh(entry: Models.IEntry) {
	return Date.now() - entry.time.recieved <= 60_000;
}

function OpenMarkerPopup({ cleanEntries, markerRefs }: {
	cleanEntries: Models.IEntry[];
	markerRefs: React.RefObject<MarkersByIndex>;
}) {
	const automaticPopup = useRef<string | null>(null);
	const map = useMapEvent("popupopen", () => { automaticPopup.current = null; });
	const { getUrlParameterValue, updateUrlParams } = usePopup();

	// An automatic selection survives marker remounts but belongs to this map.
	useEffect(() => {
		const pathname = window.location.pathname;
		return () => {
			const automatic = automaticPopup.current;
			if (automatic === null || window.location.pathname !== pathname) { return; }
			if (getUrlParameterValue("popup", value => value) === automatic) {
				updateUrlParams("popup");
			}
		};
	}, [getUrlParameterValue, updateUrlParams]);

	useEffect(() => {
		const readPopup = () => getUrlParameterValue("popup", value => value);
		const popup = readPopup();
		const linked = popup === null ? undefined : markerRefs.current[parseInt(popup, 10)];
		const last = cleanEntries.at(-1);
		const fallback = last && isFresh(last) ? markerRefs.current[last.index] : undefined;
		if (!linked && !fallback) { return; }

		// The cluster group adds markers asynchronously. Check visibility after the delay.
		const timeout = setTimeout(() => {
			stopWaiting();
			if (readPopup() !== popup) { return; }
			const visibleLink = linked && map.hasLayer(linked) ? linked : undefined;
			const followLatest = !visibleLink || popup === automaticPopup.current;
			const target = followLatest && fallback ? fallback : visibleLink;
			if (target && !target.isPopupOpen()) {
				target.openPopup();
				// Leaflet fires popupopen synchronously. Only remember URLs we opened automatically.
				if (followLatest) { automaticPopup.current = readPopup(); }
			}
		}, 150);

		function stopWaiting() {
			clearTimeout(timeout);
			map.off("popupopen popupclose", stopWaiting);
		}
		map.on("popupopen popupclose", stopWaiting);
		return stopWaiting;
	}, [cleanEntries, getUrlParameterValue, map, markerRefs]);

	return null;
}

function Map({ entries }: { entries: Array<Models.IEntry> }) {
	const cleanEntries = entries.filter((entry) => !entry.ignore);
	const lastEntry = cleanEntries.at(-1);
	const [contextObj] = useContext(Context);
	const [actionObj] = useContext(ActionContext);
	const showIgnored = actionObj?.showIgnored ?? false;
	const ignoredEntries = showIgnored ? entries.filter((entry) => entry.ignore) : [];
	const [mapStyle, setMapStyle] = useState(contextObj.mode);
	const [activeLayer, setActiveLayer] = useState<client.Layer>();
	const markerRefs = useRef<MarkersByIndex>({});

	const getClassName = useCallback((entry: Models.IEntry) => {
		const isStart = entry === cleanEntries[0] || (entry.time.diff && entry.time.diff >= 300);
		const isEnd = entry === lastEntry;
		let className = isEnd ? "end" : isStart ? "start" : "none"; // yes end is most recent and is more important than start
		const iconSize = className != "none" ? 22 : 14;
		className = isFresh(entry) ? "animate " + className : className; // when entry is recent append animate class

		if (entry.speed.maxSpeed?.alert) { className += " maxSpeed alert"; }
		else if (entry.speed.maxSpeed?.warning) { className += " maxSpeed warning"; }

		return { className, iconSize }
	}, [cleanEntries, lastEntry]);

	const handleMarkerRef = useCallback((index: number, marker: L.Marker | null) => {
		if (marker) {
			markerRefs.current[index] = marker;
		} else {
			delete markerRefs.current[index];
		}
	}, []);

	if (!contextObj.userInfo) {
		return <strong className="noData cut">No Login</strong>
	}
	if (!entries?.length && contextObj.userInfo && !contextObj.isLoggedIn) {  // check for entries prevents hiding map when logged out due expired token
		return ""; // empty here, since map is still there when entries, and expired message is shown in top row
	}
	if (!lastEntry) {
		return <span className="noData cut">No Data to be displayed</span>
	}

	const hasTokens = contextObj.mapToken && contextObj.trafficToken;
	const mapToken = "XXXMaptoken";
	const trafficToken = "XXXTraffictoken";


	return (
		<div className="mapStyle" data-mui-color-scheme={mapStyle}>
			<MapContainer className="mapContainer" center={[lastEntry.lat, lastEntry.lon]} zoom={13} maxZoom={19}>
				<MapZoomLimit minZoom={activeLayer?.minZoom} maxZoom={activeLayer?.maxZoom} />
				<MapRecenter lat={lastEntry.lat} lon={lastEntry.lon} fly={true} />
				<MapHideSmallCluster />
				<LocationButton lat={lastEntry.lat} lon={lastEntry.lon} />
				<LayerChangeHandler mapStyle={mapStyle} setMapStyle={setMapStyle} setActiveLayer={setActiveLayer} />

				{contextObj.isLoggedIn && <LayersControl position="bottomright">
					{layers.map((layer, index) => {
						if (layer.overlay) { return }
						let url = layer.url;

						if (url.includes(mapToken)) {
							if (hasTokens) {
								url = layer.url.replace(mapToken, contextObj.mapToken!)
							} else {
								return;
							}
						}

						return (
							<LayersControl.BaseLayer
								key={index}
								checked={layer.default == contextObj.mode}
								name={layer.name}
							>
								<TileLayer
									attribution={layer.attribution}
									url={url}
									tileSize={layer.size || 256}
									zoomOffset={layer.zoomOffset || 0}
									maxZoom={layer.maxZoom || 19}
									maxNativeZoom={layer.maxZoom || 19}
									minZoom={layer.minZoom || 0}
									minNativeZoom={layer.minZoom || 0}
								/>
							</LayersControl.BaseLayer>
						)
					})}

					{/* overlays */
						layers.map((layer, index) => {
							if (!layer.overlay) { return }
							let url = layer.url;

							if (url.includes(trafficToken)) {
								if (hasTokens) {
									url = layer.url.replace(trafficToken, contextObj.trafficToken!)
								} else {
									return;
								}
							}

							return (
								<LayersControl.Overlay
									key={index}
									checked={false}
									name={layer.name}>

									<TileLayer
										attribution={layer.attribution}
										url={url}
										tileSize={layer.size || 256}
										zoomOffset={layer.zoomOffset || 0}
										maxZoom={19}
									/>
								</LayersControl.Overlay>
							)
						})}

				</LayersControl>}

				{/* markers in group for clustering */}
				<MarkerClusterGroup key={lastEntry.index} disableClusteringAtZoom={14} animateAddingMarkers={true} maxClusterRadius={20}>
					{cleanEntries.map((entry) => {
						const iconObj = getClassName(entry);
						if (iconObj.className.includes("end")) { return } // exclude end from being in cluster group
						return <Marker
							key={entry.time.created + 0.125}
							entry={entry} cleanEntries={cleanEntries}
							iconObj={getClassName(entry)}
							markerRef={(marker) => handleMarkerRef(entry.index, marker)}
						/>
					})}
				</MarkerClusterGroup>


				{/* end marker or last / current marker */}
				<Marker
					key={lastEntry.time.created + 0.25}
					entry={lastEntry}
					cleanEntries={cleanEntries}
					iconObj={getClassName(lastEntry)}
					markerRef={(marker) => handleMarkerRef(lastEntry.index, marker)}
				/>

				{/* ignored entries: hidden by default, shown with a distinct style when toggled in the status table */}
				{ignoredEntries.map((entry) => (
					<Marker
						key={`ignored-${entry.index}`}
						entry={entry}
						cleanEntries={cleanEntries}
						iconObj={{ className: "ignored none", iconSize: 14 }}
					/>
				))}

				<OpenMarkerPopup cleanEntries={cleanEntries} markerRefs={markerRefs} />
				<MultiColorPolyline key={lastEntry.index + 0.75} cleanEntries={cleanEntries} />
			</MapContainer>
		</div >
	)
}

export default Map
