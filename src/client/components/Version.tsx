import React from 'react';

export default function Version() {
  const version = localStorage.getItem('version');

  return version ? <small className="version">v{version}</small> : null;
}
