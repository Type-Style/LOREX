import { useContext } from "react";
import { ActionContext, Context } from "../context";
import axios from "axios";

export const useGetData = (index: number | (() => number), fetchIntervalMs: number, setEntries: client.ActionContext['setEntries']) => {
	const [contextObj] = useContext(Context);

	const fetchData = async function (signal?: AbortSignal) {
		const token = localStorage.getItem("jwt");
		const returnObj: client.entryData = { isError: false, status: 200, message: "", fetchTimeData: { last: null, next: null } }

		if (!token) {
			contextObj.setLogin(false);
			return { ...returnObj, isError: true, status: 403, message: "No valid login" };
		}

		try {
			const cursor = typeof index === 'number' ? index : index();
			const requestIndex = Math.max(cursor - 1, 0);
			const response = await axios<Models.IEntries>({
				method: 'get',
				url: "/read?index=" + requestIndex + "&noCache=" + Date.now(),
				timeout: 90_000,
				signal,
				headers: {
					'Authorization': `Bearer ${token}`
				}
			});
			if (signal?.aborted) { return returnObj; }

			const { entries } = response.data;
			if (requestIndex === 0) {
				setEntries(entries);
			} else if (entries.length) {
				// Incremental reads include the previous last entry so it can be corrected.
				setEntries(previous => [...previous.slice(0, -1), ...entries]);
			}
		} catch (error) {
			if (signal?.aborted) { return returnObj; }
			console.log("error fetching data %o", error);
			const { response } = error;
			returnObj.isError = true;
			returnObj.status = response?.data?.status || response?.status || 499;
			returnObj.message = response?.data?.message || error.message || "offline";

			if (response?.status === 403 || response?.status === 401) {
				contextObj.setLogin(false);
				return returnObj;
			}
			if (response) { contextObj.setLogin(true); }
		}

		const last = Date.now();
		returnObj.fetchTimeData = { last, next: last + fetchIntervalMs };
		return returnObj;
	}

	return { fetchData }

};




export const useIgnoreData = () => {
	const [actionContext] = useContext(ActionContext);
	const [contextObj] = useContext(Context);

	const setEntries = actionContext.setEntries;

	const ignoreData = async (index: number, direction?: "before" | "after"): Promise<Omit<client.entryData, 'fetchTimeData'>> => {
		const returnObj: Omit<client.entryData, 'fetchTimeData'> = { isError: false, status: 200, message: "" };
		const token = localStorage.getItem("jwt");

		const url = "/read/ignore?index=" + index + (direction ? "&direction=" + direction : "");

		try {
			const response = await axios<Models.IEntries>({
				method: 'get',
				url,
				headers: {
					'Authorization': `Bearer ${token}`
				}
			});

			setEntries(response.data.entries);

			return returnObj;

		} catch (error) {
			console.log("error fetching data %o", error);
			returnObj.isError = true;

			if (!error.response) {
				return { ...returnObj, status: 499, message: error.message || "offline" }
			}

			if (error.response.status == 403 || error.response.status == 401) {
				contextObj.setLogin(false);
				return { ...returnObj, status: error.response.data.status || error.response.status, message: error.response.data.message || error.message }
			}

			contextObj.setLogin(true);
			return { ...returnObj, status: error.response.data.status || error.response.status, message: error.response.data.message || error.message }
		}
	}

	const resetData = async (): Promise<Omit<client.entryData, 'fetchTimeData'>> => {
		const returnObj: Omit<client.entryData, 'fetchTimeData'> = { isError: false, status: 200, message: "" };
		const token = localStorage.getItem("jwt");

		try {
			const response = await axios<Models.IEntries>({
				method: 'get',
				url: "/read?index=0",
				headers: {
					'Authorization': `Bearer ${token}`
				}
			});

			setEntries(response.data.entries);

			return returnObj;

		} catch (error) {
			console.log("error fetching data %o", error);
			returnObj.isError = true;

			if (!error.response) {
				return { ...returnObj, status: 499, message: error.message || "offline" }
			}

			if (error.response.status == 403 || error.response.status == 401) {
				contextObj.setLogin(false);
				return { ...returnObj, status: error.response.data.status || error.response.status, message: error.response.data.message || error.message }
			}

			contextObj.setLogin(true);
			return { ...returnObj, status: error.response.data.status || error.response.status, message: error.response.data.message || error.message }
		}
	}

	return { ignoreData, resetData };

}
