import { useEffect } from "react";
import { useMap } from "react-leaflet";

export const MapHideSmallCluster = () => {
	const map = useMap();

	useEffect(() => {
		const container = map.getContainer();
		const updateClusters = () => {
			container.querySelectorAll(".marker-cluster").forEach(cluster => {
				const count = cluster.querySelector("span")?.textContent?.trim();
				cluster.classList.toggle("hide", count === "2");
			});
		};

		updateClusters();
		const observer = new MutationObserver(updateClusters);
		observer.observe(container, { childList: true, characterData: true, subtree: true });
		return () => observer.disconnect();
	}, [map]);

	return null;
};
