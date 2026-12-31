import React, { useState, useContext, useEffectEvent, Suspense, useEffect, lazy } from 'react'
import { Context, ActionContext } from "../context";
import HighlightOffIcon from '@mui/icons-material/HighlightOff';
import CheckIcon from '@mui/icons-material/Check';
import ExpandIcon from '@mui/icons-material/Expand';
import Button from '@mui/material/Button';
import ModeSwitcher from '../components/ModeSwitcher';
import { useGetData } from "../hooks/useData";
import { layers } from "../scripts/layers";
import Subinfo from '../components/Subinfo';
import "../css/start.css";
import CircularProgress from "@mui/material/CircularProgress";
import { Message } from "../components/Message";


// Lazy load the components
const Status = lazy(() => import('../components/Status'));
const MiniMap = lazy(() => import('../components/MiniMap'));
const Map = lazy(() => import('../components/Map'));

const fetchIntervalMs = 1000 * 55;

// eslint-disable-next-line react-refresh/only-export-components -- exported for tests; dev builds use vite build --watch, no fast refresh
export const getIndex = (entries: Array<Models.IEntry>): number => {
  if (!entries.length) { return 0; }
  const lastEntry = entries[entries.length - 1];
  const now = new Date();
  const lastEntryDate = new Date(lastEntry.time.created);
  const isSameDay = lastEntryDate.toDateString() === now.toDateString();

  return isSameDay ? lastEntry.index + 1 : 0;
}

function Start() {
  const [collapseStatus, setCollapseStatus] = useState(false);

  const [contextObj] = useContext(Context);
  const [messageObj, setMessageObj] = useState<Omit<client.entryData, 'fetchTimeData'>>({ isError: false, status: 200, message: "" });
  const [entries, setEntries] = useState<Array<Models.IEntry>>([]);
  const [showIgnored, setShowIgnored] = useState(false);
  const [fetchTimes, setFetchTimes] = useState<{ last: number | undefined, next: number | undefined }>({ last: undefined, next: undefined });

  const actionContext: client.ActionContext = { entries, setEntries, showIgnored, setShowIgnored };

  const displayMessage = !contextObj.isLoggedIn && messageObj.status !== 401 && messageObj.status !== 403
    ? { isError: true, status: 403, message: contextObj.userInfo ? "Login expired" : "No valid login" }
    : messageObj;

  const { fetchData } = useGetData(() => getIndex(entries), fetchIntervalMs, update => {
    setEntries(current => {
      // Reset or Ignore may have replaced the list while this poll was pending.
      if (current !== entries) { return current; }
      return typeof update === 'function' ? update(current) : update;
    });
  });
  const readEntries = useEffectEvent(fetchData);

  useEffect(() => {
    if (!contextObj.isLoggedIn) { return; }

    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;

    async function poll() {
      const { isError, status, message, fetchTimeData } = await readEntries(controller.signal);
      if (controller.signal.aborted) { return; }

      setMessageObj({ isError, status, message });
      const { last, next } = fetchTimeData;
      if (last !== null && next !== null) {
        setFetchTimes({ last, next });
        timer = setTimeout(poll, fetchIntervalMs);
      }
    }

    void poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [contextObj.isLoggedIn]);

  const logOut = () => {
    setMessageObj({ isError: true, status: 403, message: "No valid login" });
    contextObj.setLogin(false);
    localStorage.clear();
  };

  return (
    <ActionContext value={[actionContext]}>
      <div className={`start ${collapseStatus ? "collapseStatus" : ""}`}>
        <div className="grid-item info">
          <Message messageObj={displayMessage} page="start" />

          <Button
            className={`loginButton ${contextObj.isLoggedIn ? "loginButton--loggedIn" : ''} cut`}
            variant="contained"
            href={contextObj.isLoggedIn ? undefined : "/login"}
            onClick={contextObj.isLoggedIn ? logOut : undefined}
            endIcon={contextObj.isLoggedIn ? <CheckIcon /> : null}
            startIcon={contextObj.isLoggedIn ? null : <HighlightOffIcon />}
            color={contextObj.isLoggedIn ? "success" : "error"}
            size="large"
          >
            {contextObj.isLoggedIn ? "Logged In" : "Logged Out"}
          </Button>
        </div>

        <div className="grid-item map cut">
          {entries.length > 0 &&
            <Suspense fallback={<div className="loading box cut"><CircularProgress color="inherit" /></div>}>
              <Map entries={entries} />
            </Suspense>
          }
        </div>

        <div className="grid-item theme"><ModeSwitcher /></div>

        {contextObj.isLoggedIn && entries.length > 0 ? (
          <div className={`grid-item status ${entries.length ? "cut-after" : 'emptyData'}`}>
            <Suspense fallback={<div className="loading"><CircularProgress color="inherit" /></div>}>
              <ExpandIcon className="expand" onClick={() => setCollapseStatus(prev => !prev)} />
              <Status entries={entries} collapse={collapseStatus} />
            </Suspense>
          </div>
        ) : (
          <span className="noData hide@mobile cut">{contextObj.isLoggedIn ? "No Data to be displayed" : "No Login"}</span>
        )}

        {contextObj.isLoggedIn && entries.length > 0 &&
          <div className="grid-item images">
            {layers.map((layer, index) => {
              return (
                <Suspense fallback={<div className="loading box cut"><CircularProgress color="inherit" /></div>} key={index}>
                  <MiniMap layer={layer} index={index} lastEntry={entries[entries.length - 1]} />
                </Suspense>
              )
            })}
          </div>
        }

        <div className="grid-item subinfo">
          <Subinfo entries={entries} isLoggedIn={contextObj.isLoggedIn} fetchTimes={fetchTimes} />
        </div>
      </div>
      <svg className="bg-pattern" xmlns="http://www.w3.org/2000/svg">
        <rect width="100%" height="100%" fill="url(#repeatingGradient)" />
      </svg>
    </ActionContext>
  )
}

export default Start
