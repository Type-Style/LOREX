import React, { Suspense, useEffect, useLayoutEffect, useState } from 'react';
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { useColorScheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import Start from '../pages/Start';
import axios from "axios";
import { convertJwt } from "../scripts/convertJwt";
import { Context } from "../context";


const Login = React.lazy(() => import('../pages/Login'));

// eslint-disable-next-line react-refresh/only-export-components -- exported for tests; dev builds use vite build --watch, no fast refresh
export function loginDefault(userInfo) {
  if (!userInfo) { return false; }

  const date = new Date();
  const exp = userInfo.exp
  return date.getTime() / 1000 <= exp;
}

const router = createBrowserRouter([
  {
    path: "/",
    element: <Start />,
  },
  {
    path: "/login",
    element: (
      <Suspense fallback={<div>Loading...</div>}>
        <Login />
      </Suspense>
    )
  }
]);


const App = () => {
  const [userInfo, setUserInfo] = useState<false | { user: string; exp: number }>(convertJwt());
  const [isLoggedIn, setLogin] = useState(loginDefault(userInfo));
  const { mode, setMode } = useColorScheme();
  const prefersDarkMode = useMediaQuery('(prefers-color-scheme: dark)');
  // A new login replaces userInfo even if isLoggedIn stays true.
  const activeLogin = isLoggedIn && userInfo;
  const [tokens, setTokens] = useState<{
    login: typeof activeLogin;
    mapToken: string;
    trafficToken: string;
  }>();
  const { mapToken, trafficToken } = tokens?.login === activeLogin
    ? tokens
    : { mapToken: null, trafficToken: null };

  const contextObj:client.AppContext = { isLoggedIn, setLogin, userInfo, setUserInfo, mode, setMode, prefersDarkMode, mapToken, trafficToken }

  useLayoutEffect(() => {
    // patch data attribute (removed from mui in new version)
    const hasDataAttribute = document.documentElement.dataset.muiColorScheme;
    if (!hasDataAttribute) {
      setMode(prefersDarkMode ? "dark" : "light");
    }
    document.documentElement.dataset.muiColorScheme = mode;
  }, [prefersDarkMode, setMode, mode]);


  useEffect(() => {
    if (!activeLogin) { return; }
    let active = true;

    const fetchToken = async (path: string) => {
      try {
        const token = localStorage.getItem("jwt");
        const response = await axios.get<{ token: string }>(path, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        return response.data.token;
      } catch (error) {
        if (!active) { return; }
        const status = error?.response?.status;
        if (status >= 400 && status < 500) {
          setLogin(false);
        }
        console.error(`Error fetching ${path}:`, error);
      }
    };

    Promise.all([
      fetchToken("/read/maptoken"),
      fetchToken("/read/traffictoken"),
    ]).then(([mapToken, trafficToken]) => {
      if (active && mapToken && trafficToken) {
        setTokens({ login: activeLogin, mapToken, trafficToken });
      }
    });

    return () => { active = false; };
  }, [activeLogin]);

  return (
    <Context value={[contextObj]}>
      <RouterProvider router={router} />
    </Context>
  );
}

export default App;